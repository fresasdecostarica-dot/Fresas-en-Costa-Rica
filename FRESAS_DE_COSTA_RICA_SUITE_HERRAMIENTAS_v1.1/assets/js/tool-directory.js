(() => {
  const search = document.querySelector('#tool-search');
  const grid = document.querySelector('#directory-grid');
  const cards = [...document.querySelectorAll('[data-directory-card]')];
  const status = document.querySelector('#directory-status');
  const empty = document.querySelector('#directory-empty');
  if (!search || !grid || !status) return;
  const filter = () => {
    const query = search.value.trim().toLocaleLowerCase('es-CR');
    let visible = 0;
    cards.forEach(card => {
      const match = !query || (card.dataset.search || card.textContent).toLocaleLowerCase('es-CR').includes(query);
      card.classList.toggle('hidden', !match);
      if (match) visible += 1;
    });
    if (empty) empty.classList.toggle('hidden', visible > 0);
    status.textContent = query ? `Se muestran ${visible} de ${cards.length} herramientas para “${search.value.trim()}”.` : `Mostrando ${cards.length} herramientas.`;
  };
  search.addEventListener('input', filter);
  search.addEventListener('search', filter);
})();
