// Separate webhook endpoint without authentication
// This is needed because PayOS webhook doesn't send Authorization header

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createDbClient } from "../_shared/db-client.ts";
import { withAxiom, type Logger } from "../_shared/axiom.ts";
import { currentPlan, isPlanId, planExpiry, PLANS } from "../_shared/plans.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
};

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Chuẩn hoá MỘT giá trị theo đúng quy ước ký của PayOS:
 *   null / undefined / chuỗi "null" / "undefined"  →  chuỗi RỖNG
 *   mảng                                            →  JSON.stringify của mảng
 *   còn lại                                         →  String(value)
 * Bản cũ nối thẳng `${value}` nên `null` thành chuỗi "null" → chữ ký LUÔN lệch,
 * và đó là lý do phải để chế độ shadow suốt (docs/security-checklist.md A1).
 */
function payosValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value === "null" || value === "undefined") return "";
  if (Array.isArray(value)) {
    return JSON.stringify(
      value.map((item) => {
        if (item && typeof item === "object") {
          const sorted: Record<string, unknown> = {};
          for (const k of Object.keys(item as Record<string, unknown>).sort()) {
            sorted[k] = (item as Record<string, unknown>)[k] ?? "";
          }
          return sorted;
        }
        return item;
      }),
    );
  }
  return String(value);
}

async function verifyWebhookSignature(payload: Record<string, any>, receivedSignature: string, secretKey: string): Promise<boolean> {
  try {
    // Sort keys alphabetically
    const sortedKeys = Object.keys(payload).sort();

    // Create string: key1=value1&key2=value2&...
    const dataString = sortedKeys.map((key) => `${key}=${payosValue(payload[key])}`).join("&");

    const encoder = new TextEncoder();
    const keyData = encoder.encode(secretKey);
    const messageData = encoder.encode(dataString);
    
    const cryptoKey = await crypto.subtle.importKey("raw", keyData, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const signatureBuffer = await crypto.subtle.sign("HMAC", cryptoKey, messageData);
    const hashArray = Array.from(new Uint8Array(signatureBuffer));
    const expectedSignature = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
    
    return timingSafeEqual(expectedSignature, receivedSignature);
  } catch (error) {
    console.error("Signature verification error:", error);
    return false;
  }
}

/**
 * Hỏi thẳng PayOS: đơn `orderCode` đã thanh toán chưa.
 * Đây là NGUỒN SỰ THẬT — không phụ thuộc vào payload người gọi gửi lên, nên kẻ
 * giả mạo không qua được. Trả false khi thiếu credential, lỗi mạng, hoặc đơn
 * chưa ở trạng thái PAID (thà bỏ sót còn hơn mở nhầm).
 */
// Trả true chỉ khi PayOS nói đơn đã PAID **và** số tiền PayOS thu khớp số trong
// payload — payload ở nhánh này là dữ liệu không ký, số tiền trong đó tự điền được.
async function confirmWithPayOS(orderCode: unknown, amount: unknown, log: Logger): Promise<boolean> {
  const clientId = Deno.env.get("PAYOS_CLIENT_ID");
  const apiKey = Deno.env.get("PAYOS_API_KEY");
  if (!clientId || !apiKey || orderCode === null || orderCode === undefined) {
    log.error("payos.confirm_unavailable", { orderCode, hasCreds: Boolean(clientId && apiKey) });
    return false;
  }

  try {
    const res = await fetch(
      `https://api-merchant.payos.vn/v2/payment-requests/${encodeURIComponent(String(orderCode))}`,
      { headers: { "x-client-id": clientId, "x-api-key": apiKey } },
    );
    if (!res.ok) {
      log.error("payos.confirm_http_error", { orderCode, status: res.status });
      return false;
    }
    const body = await res.json();
    const paid = body?.code === "00" && body?.data?.status === "PAID";
    if (paid && body?.data?.amount !== amount) {
      log.error("payos.confirm_amount_mismatch", { orderCode, payos: body?.data?.amount, payload: amount });
      return false;
    }
    return paid;
  } catch (error) {
    // Đường xác minh dự phòng chết thì đơn thật cũng bị từ chối — im lặng ở đây
    // là khách trả tiền mà thiệp không mở, không ai biết.
    log.error("payos.confirm_failed", { orderCode, message: error instanceof Error ? error.message : String(error) });
    return false;
  }
}

const jsonRes = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

/**
 * Chốt đơn mua thêm khách (guest_addons) theo order_id. null = không có đơn đó (bên gọi
 * xử lý tiếp như đơn gói thiệp). Chỉ chuyển từ `pending` nên PayOS gửi lặp không cộng hai lần.
 */
// deno-lint-ignore no-explicit-any
async function applyGuestAddon(db: any, paymentData: any, orderId: string, log: Logger): Promise<Response | null> {
  const { data: addon, error } = await db
    .from("guest_addons")
    .select("id, wedding_id, side, guests, amount, status")
    .eq("order_id", orderId)
    .maybeSingle();
  if (error) {
    log.error("guest_addon.webhook_read_failed", { order_id: orderId, code: error.code, message: error.message });
    return jsonRes({ error: "Failed to read order" }, 500);
  }
  if (!addon) return null;
  if (addon.status !== "pending") {
    log.info("guest_addon.already_applied", { order_id: orderId, status: addon.status });
    return jsonRes({ success: true, message: "Already processed" }, 200);
  }
  if (paymentData.amount !== addon.amount) {
    log.error("guest_addon.amount_mismatch", { order_id: orderId, expected: addon.amount, received: paymentData.amount });
    return jsonRes({ error: "Amount mismatch" }, 400);
  }
  const status = paymentData.code === "00" ? "completed" : "failed";
  const { data: updated, error: upErr } = await db
    .from("guest_addons")
    .update({ status, paid_at: status === "completed" ? new Date().toISOString() : null })
    .eq("id", addon.id)
    .eq("status", "pending")
    .select("id");
  if (upErr) {
    log.error("guest_addon.update_failed", { order_id: orderId, manage_id: addon.wedding_id, code: upErr.code, message: upErr.message });
    return jsonRes({ error: "Failed to update order" }, 500);
  }
  if (!updated?.length) return jsonRes({ success: true, message: "Already processed" }, 200);

  const { error: logErr } = await db.from("payment_logs").insert({
    order_id: paymentData.orderCode,
    manage_id: addon.wedding_id,
    event_type: "webhook_received",
    payload: { ...paymentData, kind: "guest_addon", side: addon.side, guests: addon.guests },
  });
  if (logErr) log.error("guest_addon.log_failed", { order_id: orderId, code: logErr.code, message: logErr.message });
  log.info("guest_addon.applied", { order_id: orderId, manage_id: addon.wedding_id, side: addon.side, guests: addon.guests, status });
  return jsonRes({ success: true, message: "Webhook processed successfully" }, 200);
}

serve(withAxiom("payos-webhook", async (req, log) => {
  // Handle OPTIONS for CORS
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // Handle GET for PayOS verification
  if (req.method === "GET") {
    return new Response(JSON.stringify({ 
      message: "PayOS Webhook endpoint is active",
      status: "ok" 
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Handle POST for actual webhook
  if (req.method === "POST") {
    try {
      // KHÔNG dump cả payload ra log: nó mang chữ ký và thông tin giao dịch.
      // Cần soi thì đã có `payos.signature_check` trên Axiom + bảng payment_logs.
      const payload = await req.json();

      // Verify signature
      const checksumKey = Deno.env.get("PAYOS_CHECKSUM_KEY");
      if (!checksumKey) {
        throw new Error("Missing PAYOS_CHECKSUM_KEY");
      }

      // ── Xác thực webhook: HAI lớp, không còn shadow mode ──────────────────
      // Endpoint này public (verify_jwt off). Trước đây chữ ký sai vẫn xử lý đơn
      // trừ khi có biến môi trường PAYOS_ENFORCE_SIGNATURE=true → ai cũng POST
      // được một đơn "đã trả tiền" (docs/security-checklist.md A1).
      //
      // Lớp 1: chữ ký HMAC trên `payload.data`.
      // Lớp 2: chữ ký không khớp thì HỎI THẲNG PayOS đơn đó đã trả chưa. Nhờ vậy
      //   chốt fail-closed với kẻ giả mạo mà KHÔNG rủi ro chặn nhầm giao dịch
      //   thật nếu quy ước ký của PayOS đổi — thứ đã làm lớp 1 lệch suốt.
      // Không lớp nào qua → 401, không đụng vào DB.
      const receivedSignature = payload.signature;
      const orderCode = payload?.data?.orderCode ?? null;

      const signatureValid = receivedSignature
        ? await verifyWebhookSignature(payload.data, receivedSignature, checksumKey)
        : false;

      let verifiedBy = signatureValid ? "signature" : "";

      if (!signatureValid) {
        const confirmed = await confirmWithPayOS(orderCode, payload?.data?.amount, log);
        if (confirmed) verifiedBy = "payos_api";
        // Chữ ký lệch mà PayOS xác nhận là đơn thật → quy ước ký đang sai, phải
        // thấy được để sửa; nhưng đừng chặn tiền của khách vì lỗi của mình.
        log.warn("payos.signature_mismatch", {
          orderCode,
          hasSignature: Boolean(receivedSignature),
          apiConfirmed: confirmed,
        });
      }

      log.info("payos.signature_check", {
        orderCode,
        hasSignature: Boolean(receivedSignature),
        matched: signatureValid,
        verifiedBy: verifiedBy || "none",
      });

      if (!verifiedBy) {
        log.error("payos.webhook_rejected", {
          orderCode,
          hasSignature: Boolean(receivedSignature),
        });
        return new Response(JSON.stringify({ error: "Invalid signature" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Extract payment data
      const paymentData = payload.data;
      if (!paymentData) {
        log.error("payos.missing_payment_data", {});
        return new Response(JSON.stringify({ error: "Missing payment data" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Initialize Supabase client with service role key
      const supabaseClient = createDbClient(log);

      // Get wedding record by order_id
      // PayOS sends orderCode as number, but we store it as "ORDER-{orderCode}"
      const orderCodeFromPayOS = paymentData.orderCode;
      const fullOrderId = `ORDER-${orderCodeFromPayOS}`;
      
      console.log("Looking for order:", fullOrderId);
      
      const { data: weddingData, error: weddingError } = await supabaseClient
        .from("weddings")
        .select("id, theme, payment_amount, payment_status, plan, plan_expires_at, pending_plan, pending_side, pending_amount, pending_theme")
        .eq("payment_order_id", fullOrderId)
        .single();

      if (weddingError || !weddingData) {
        const addonRes = await applyGuestAddon(supabaseClient, paymentData, fullOrderId, log);
        if (addonRes) return addonRes;
        console.error("Wedding not found:", weddingError);
        // Khách đã trả tiền nhưng không tìm ra thiệp tương ứng → tiền vào mà thiệp
        // không mở. Phải cảnh báo được, không để lẫn trong console.
        log.error("payos.wedding_not_found", {
          orderCode: orderCodeFromPayOS,
          payment_order_id: fullOrderId,
          error: weddingError?.message,
        });
        return new Response(JSON.stringify({ error: "Wedding not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const manage_id = weddingData.id;
      const theme_name = weddingData.theme || "template1";

      // Thiệp đã "completed" mà đơn còn treo pending_plan = đơn NÂNG gói. Đã
      // completed mà không còn pending_plan = đơn này áp xong rồi (PayOS gửi lặp)
      // → trả 200 luôn, áp lần nữa là cộng hạn hai lần.
      const isUpgrade = weddingData.payment_status === "completed";
      if (isUpgrade && !weddingData.pending_plan) {
        log.info("payos.already_applied", { orderCode: orderCodeFromPayOS, manage_id });
        return new Response(JSON.stringify({ success: true, message: "Already processed" }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Số tiền kỳ vọng là số đã chốt lúc tạo đơn (pending_amount, đơn cũ trước khi
      // có gói thì payment_amount) — đã trừ mã giảm giá và do chính payment-handler
      // ghi nên vẫn tin được. Đơn cũ hơn nữa chưa có cả hai → rơi về giá niêm yết.
      let expectedAmount: number | null = weddingData.pending_amount ??
        (isUpgrade ? null : weddingData.payment_amount) ?? null;

      if (expectedAmount === null && isUpgrade) {
        log.error("payos.upgrade_amount_missing", { orderCode: orderCodeFromPayOS, manage_id });
        return new Response(JSON.stringify({ error: "Missing order amount" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (expectedAmount === null) {
        const { data: pricingData, error: pricingError } = await supabaseClient
          .from("template_pricing")
          .select("price")
          .eq("template_name", theme_name)
          .eq("is_active", true)
          .single();

        if (pricingError || !pricingData) {
          console.error("Pricing validation error:", pricingError);
          log.error("payos.pricing_not_found", {
            orderCode: orderCodeFromPayOS,
            manage_id,
            theme: theme_name,
            error: pricingError?.message,
          });
          return new Response(JSON.stringify({ error: "Invalid template pricing" }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        expectedAmount = pricingData.price;
      }

      if (paymentData.amount !== expectedAmount) {
        console.error("Amount mismatch. Expected:", expectedAmount, "Got:", paymentData.amount);
        // Vừa là dấu hiệu cấu hình giá sai, vừa là dấu hiệu có người thử giả mạo
        // webhook với số tiền tự đặt → cần thấy được trên Axiom.
        log.error("payos.amount_mismatch", {
          orderCode: orderCodeFromPayOS,
          manage_id,
          expected: expectedAmount,
          received: paymentData.amount,
        });
        return new Response(JSON.stringify({ error: "Amount mismatch" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Update wedding record
      const payment_status = paymentData.code === "00" ? "completed" : "failed";

      // Đơn nâng gói thất bại: thiệp vẫn giữ gói cũ, KHÔNG được hạ payment_status
      // (hạ là thiệp hết hạn gói thoát khoá) — chỉ gỡ đơn đang treo.
      const updateFields: Record<string, unknown> = isUpgrade && payment_status !== "completed"
        ? {}
        : {
          payment_status,
          transaction_id: paymentData.transactionDateTime || paymentData.orderCode,
          payment_time: new Date().toISOString(),
        };
      updateFields.pending_plan = null;
      updateFields.pending_side = null;
      updateFields.pending_amount = null;
      updateFields.pending_theme = null;
      // Thanh toán thành công → gỡ hạn dùng thử, áp gói. Đơn tạo trước khi có gói
      // (pending_plan null) là đơn mua trọn đời như xưa.
      if (payment_status === "completed") {
        const to = isPlanId(weddingData.pending_plan) ? weddingData.pending_plan : "lifetime";
        const from = isUpgrade ? currentPlan(weddingData) : null;
        updateFields.expires_at = null;
        updateFields.plan = to;
        updateFields.plan_expires_at = planExpiry(from, weddingData.plan_expires_at, to);
        // Gói 1 bên: bên khách chọn lúc tạo đơn. Gói 2 bên (kể cả nâng từ gói 1 bên) gỡ về null.
        const oneSide = PLANS[to].sides === 1;
        const side = weddingData.pending_side;
        if (oneSide && side !== "groom" && side !== "bride") {
          // Không nên xảy ra (payment-handler bắt buộc side) — tiền đã vào nên vẫn mở thiệp, cả hai bên.
          log.error("payos.plan_side_missing", { orderCode: orderCodeFromPayOS, manage_id, plan: to });
        }
        updateFields.plan_side = oneSide && (side === "groom" || side === "bride") ? side : null;
        // Trả giá mẫu nào nhận mẫu đó: đơn chốt tiền theo mẫu lúc tạo, mà thiệp chưa
        // trả tiền vẫn đổi mẫu được giữa chừng (docs/security-checklist.md A29).
        if (weddingData.pending_theme && weddingData.pending_theme !== weddingData.theme) {
          log.warn("payos.theme_restored", {
            manage_id, paid_theme: weddingData.pending_theme, current_theme: weddingData.theme,
          });
          updateFields.theme = weddingData.pending_theme;
        }
        // Nâng gói: cộng phần GÓI của đơn (trừ khách mua kèm, chỉnh ở khối guest_addons bên dưới).
        if (isUpgrade) updateFields.payment_amount = (weddingData.payment_amount ?? 0) + paymentData.amount;
      }

      // Khách mua thêm kèm đơn gói (guest_addons.plan_order_id) — chốt TRƯỚC hàng weddings:
      // hỏng thì trả 500 để PayOS gửi lại; chốt weddings trước mà bước này hỏng thì lượt gửi lại
      // rơi vào nhánh "đã áp" và khách trả tiền mà không có chỗ. Chỉ đổi hàng `pending` nên
      // chạy lại an toàn. Số tiền đã đối chiếu ở trên (pending_amount gồm cả phần này).
      {
        // Tiền khách mua kèm (mọi trạng thái — lượt gửi lại thì hàng đã `completed`) để
        // payment_amount chỉ giữ tiền gói. Đọc hỏng là dừng: đoán 0 là ghi lẫn hai loại tiền.
        const { data: bundled, error: bundledErr } = await supabaseClient
          .from("guest_addons")
          .select("amount")
          .eq("plan_order_id", fullOrderId);
        if (bundledErr) {
          log.error("payos.addon_read_failed", { manage_id, order_id: fullOrderId, code: bundledErr.code, message: bundledErr.message });
          return new Response(JSON.stringify({ error: "Failed to read guest add-ons" }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        const bundledAmount = (bundled ?? []).reduce((n: number, r: { amount: number }) => n + (Number(r.amount) || 0), 0);
        if (typeof updateFields.payment_amount === "number") {
          updateFields.payment_amount = Math.max(0, updateFields.payment_amount - bundledAmount);
        }

        const { error: addonErr } = await supabaseClient
          .from("guest_addons")
          .update({ status: payment_status, paid_at: payment_status === "completed" ? new Date().toISOString() : null })
          .eq("plan_order_id", fullOrderId)
          .eq("status", "pending");
        if (addonErr) {
          log.error("payos.addon_update_failed", { manage_id, order_id: fullOrderId, code: addonErr.code, message: addonErr.message });
          return new Response(JSON.stringify({ error: "Failed to update guest add-ons" }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      // Khoá theo đúng đơn + trạng thái vừa đọc: hai lượt webhook chạy song song thì
      // lượt sau chờ khoá hàng, đọc lại điều kiện và không khớp → không áp lần hai.
      let updateQ = supabaseClient
        .from("weddings")
        .update(updateFields)
        .eq("id", manage_id)
        .eq("payment_order_id", fullOrderId);
      updateQ = weddingData.pending_plan
        ? updateQ.eq("pending_plan", weddingData.pending_plan)
        : updateQ.is("pending_plan", null);
      // Hỏi cả is.null: neq của PostgREST bỏ sót hàng NULL.
      if (!isUpgrade) updateQ = updateQ.or("payment_status.is.null,payment_status.neq.completed");
      const { data: updated, error: updateError } = await updateQ.select("id");

      if (updateError) {
        console.error("Update error:", updateError);
        log.error("payos.update_failed", {
          manage_id,
          error: updateError.message,
          code: updateError.code,
          details: updateError.details,
        });
        return new Response(JSON.stringify({ error: "Failed to update payment status" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!updated?.length) {
        log.info("payos.already_applied", { orderCode: orderCodeFromPayOS, manage_id });
        return new Response(JSON.stringify({ success: true, message: "Already processed" }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Đánh dấu mã giảm giá đã dùng xong (xem changelogs/RC1.8). Thanh toán
      // THẤT BẠI thì KHÔNG trả lượt: lượt đã trừ lúc áp mã và không hoàn lại.
      // Tiền đã vào rồi nên lỗi ở đây CHỈ ghi log, không được trả lỗi cho PayOS.
      if (payment_status === "completed") {
        const { data: promoResult, error: promoError } = await supabaseClient
          .rpc("cx_promo_redeem", { p_order_id: fullOrderId });
        if (promoError || promoResult?.ok === false) {
          log.error("promo.redeem_failed", {
            order_id: fullOrderId,
            manage_id,
            error: promoError?.message,
            result: promoResult,
          });
        }
      }

      // Log webhook event
      await supabaseClient.from("payment_logs").insert({
        order_id: paymentData.orderCode,
        manage_id,
        event_type: "webhook_received",
        payload: paymentData,
      });

      console.log("Payment updated successfully:", manage_id, payment_status);

      return new Response(JSON.stringify({ 
        success: true,
        message: "Webhook processed successfully" 
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });

    } catch (error) {
      log.error("payos.webhook_failed", { message: error instanceof Error ? error.message : String(error) });
      return new Response(JSON.stringify({ 
        error: error.message || "Internal server error" 
      }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  // Method not allowed
  return new Response(JSON.stringify({ error: "Method not allowed" }), {
    status: 405,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}));
