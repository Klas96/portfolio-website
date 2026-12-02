(async function () {
  const login = document.querySelector('#login');
  const countsForm = document.querySelector('#counts');
  const statusEl = document.querySelector('#status');
  const password = document.querySelector('#password');
  const alphabet = window.Shop ? window.Shop.ALPHABET : [];

  function say(text) { statusEl.textContent = text; }

  async function post(body) {
    const response = await fetch('/api/lager', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const payload = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(payload.message || 'Lagret svarade inte.');
    return payload;
  }

  function draw(counts) {
    countsForm.replaceChildren();
    alphabet.forEach(function (letter) {
      const label = document.createElement('label');
      label.textContent = letter;
      const input = document.createElement('input');
      input.name = letter;
      input.type = 'number';
      input.required = true;
      input.min = '-500';
      input.max = '10000';
      input.step = '1';
      input.value = String(counts[letter]);
      label.appendChild(input);
      countsForm.appendChild(label);
    });
    const save = document.createElement('button');
    save.className = 'btn';
    save.type = 'submit';
    save.textContent = 'Spara lager';
    countsForm.appendChild(save);
    countsForm.hidden = false;
  }

  login.addEventListener('submit', async function (event) {
    event.preventDefault();
    say('');
    try {
      const payload = await post({ password: password.value });
      draw(payload.counts);
      say('Lagret är inladdat.');
    } catch (err) {
      say(err.message);
    }
  });

  countsForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    const counts = {};
    alphabet.forEach(function (letter) {
      counts[letter] = Number(new FormData(countsForm).get(letter));
    });
    say('');
    try {
      const payload = await post({ password: password.value, counts: counts });
      draw(payload.counts);
      say('Lagret är sparat.');
    } catch (err) {
      say(err.message);
    }
  });
})();
