(async function () {
  const box = document.querySelector('#kvitto');
  if (!box || !window.Shop) return;
  const id = new URLSearchParams(location.search).get('session_id');
  if (!id) return;
  try {
    const response = await fetch('/api/session?session_id=' + encodeURIComponent(id));
    const data = await response.json();
    if (!response.ok || !data.ok) {
      box.textContent = data.message || 'Kassan öppnar snart';
      return;
    }
    if (data.paid) {
      localStorage.removeItem('djuralfabetet.cart.v1');
      const count = document.querySelector('[data-cart-count]');
      if (count) count.textContent = '0';
      box.textContent = 'Betalningen är registrerad'
        + (data.email ? ' för ' + data.email : '')
        + (data.amountOre != null ? '. Summa ' + window.Shop.formatKr(data.amountOre) + '.' : '.');
    } else {
      box.textContent = 'Vi väntar på att betalningen ska bli klar. Du får en bekräftelse från Stripe.';
    }
  } catch (err) {
    box.textContent = 'Kvittot kunde inte hämtas just nu. Om du betalade syns ordern ändå hos oss.';
  }
})();
