import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Alert } from "components/ui";

/**
 * To'lov shlyuzidan qaytgach (`?payment=paid|cancelled`) natijani ko'rsatadi
 * va parametrni URL'dan olib tashlaydi (sahifa yangilansa qayta chiqmasligi uchun).
 */
const PaymentResultNotice = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [status] = useState(() => params.get("payment"));
  const [visible, setVisible] = useState(Boolean(status));

  useEffect(() => {
    if (params.has("payment")) {
      const next = new URLSearchParams(params);
      next.delete("payment");
      setParams(next, { replace: true });
    }
  }, [params, setParams]);

  if (!visible || !["paid", "cancelled"].includes(status)) return null;

  const success = status === "paid";
  return (
    <Alert tone={success ? "success" : "warning"} className="mb-6" onClose={() => setVisible(false)}>
      {success ? t("payment_result.paid") : t("payment_result.cancelled")}
    </Alert>
  );
};

export default PaymentResultNotice;
