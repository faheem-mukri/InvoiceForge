function resultPage(title, message) {
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head><body style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:80px auto;text-align:center;color:#1f2937;padding:0 20px"><div style="width:48px;height:48px;border-radius:12px;background:#2563eb;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:bold;margin:0 auto 16px">IF</div><h2 style="margin:0 0 8px">${title}</h2><p style="color:#6b7280">${message}</p></body></html>`;
}

function paySuccess(_req, res) {
  return res.send(
    resultPage(
      "Payment received",
      "Thank you! Your payment was successful. A receipt has been emailed to you."
    )
  );
}

function payCancel(_req, res) {
  return res.send(
    resultPage(
      "Payment canceled",
      "Your payment was canceled."
    )
  );
}

module.exports = {
  paySuccess,
  payCancel,
};
