(() => {
  const example = document.querySelector(".payment-example");
  if (!example) return;
  const amount = example.querySelector("#deposito");
  const identified = example.querySelector("#identificado");
  const applied = example.querySelectorAll("[data-applied]");
  const due = example.querySelectorAll("[data-due]");
  const formatter = new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  });
  const pesos = (value) => formatter.format(value);
  const rent = 10000;

  function update() {
    const deposit = amount.valueAsNumber;
    const payment = identified.checked ? Math.min(deposit, 2 * rent) : 0;
    const first = Math.min(payment, rent);
    const balance = 2 * rent - payment;
    example.querySelector("[data-deposit]").textContent = pesos(deposit);
    amount.setAttribute("aria-valuetext", pesos(deposit) + " MXN");
    [first, payment - first].forEach((paid, index) => {
      applied[index].textContent = pesos(paid);
      due[index].textContent = pesos(rent - paid);
    });
    example.querySelector("[data-total]").textContent = pesos(payment);
    example.querySelector("[data-balance]").textContent = pesos(balance);

    let note;
    if (!deposit) {
      note = "Sin depósito, quedan las dos rentas pendientes.";
    } else if (!identified.checked) {
      note = "Hay " + pesos(deposit) + " sin identificar. Las dos rentas siguen pendientes.";
    } else if (deposit > payment) {
      note = "Ambas rentas están cubiertas. Quedan " + pesos(deposit - payment) + " sin aplicar.";
    } else if (!balance) {
      note = "Las dos rentas están cubiertas. El saldo es cero.";
    } else {
      const pending = first < rent ? "entre las dos rentas" : "en la segunda renta";
      note = "Quedan " + pesos(balance) + " por cobrar " + pending + ".";
    }
    example.querySelector("[data-payment-note]").textContent = note;
  }

  example.addEventListener("input", update);
  example.addEventListener("change", () => {
    window.jancoAnalytics?.track("use_payment_example");
  }, { once: true });
  update();
  example.querySelector("[data-payment-controls]").hidden = false;
})();
