(() => {
  const host = document.querySelector('#cost-rows');
  if (!host || !window.ToolKit || !window.FCRMath) return;
  const $ = (selector) => document.querySelector(selector);
  const number = ToolKit.number;
  const format = ToolKit.format;
  const money = (value) => ToolKit.crc(value, 0);
  const presets = { 13000: 'standard', 11000: 'frequent' };
  let rowId = 0;
  let mode = 'business';

  const field = ({ id, label, value = '', placeholder = '', type = 'number', min = '0', step = '0.01', inputmode = 'decimal' }) => {
    const wrap = document.createElement('div'); wrap.className = 'field';
    const lab = document.createElement('label'); lab.htmlFor = id; lab.textContent = label;
    const input = document.createElement('input'); input.id = id; input.className = 'input'; input.type = type; input.value = value; input.placeholder = placeholder;
    if (type === 'number') { input.min = min; input.step = step; input.inputMode = inputmode; }
    wrap.append(lab, input); return { wrap, input };
  };

  const addRow = (item = {}) => {
    rowId += 1;
    const id = `cost-${rowId}`;
    const row = document.createElement('div'); row.className = 'line-item cost-line-item'; row.dataset.costRow = String(rowId);
    const name = field({ id: `${id}-name`, label: 'Ingrediente', type: 'text', value: item.name || '', placeholder: 'Ej. fresa congelada, leche…' });
    name.input.maxLength = 80; name.input.dataset.role = 'name'; name.input.autocomplete = 'off';
    const price = field({ id: `${id}-price`, label: 'Precio del empaque (₡)', value: item.price ?? '', placeholder: 'Precio real de compra', step: '1' }); price.input.dataset.role = 'price';
    const priceHint = document.createElement('span'); priceHint.className = 'hint'; priceHint.textContent = 'CRC sin separador de miles'; price.wrap.append(priceHint);
    const content = field({ id: `${id}-content`, label: 'Contenido del empaque', value: item.content ?? '', placeholder: 'Cantidad en la unidad', step: '0.01' }); content.input.dataset.role = 'content';
    const units = document.createElement('div'); units.className = 'field';
    const unitsLabel = document.createElement('label'); unitsLabel.htmlFor = `${id}-unit`; unitsLabel.textContent = 'Unidad compatible';
    const select = document.createElement('select'); select.className = 'select'; select.id = `${id}-unit`; select.dataset.role = 'unit';
    [['g', 'g'], ['kg', 'kg'], ['ml', 'ml'], ['L', 'L'], ['unidades', 'unidades'], ['paquetes', 'paquetes']].forEach(([value, label]) => { const option = document.createElement('option'); option.value = value; option.textContent = label; select.append(option); });
    select.value = item.unit || 'g';
    const used = field({ id: `${id}-used`, label: 'Cantidad usada', value: item.used ?? '', placeholder: 'Cantidad en la misma unidad', step: '0.01' }); used.input.dataset.role = 'used';
    const cost = document.createElement('div'); cost.className = 'field field-cost-result';
    const costLabel = document.createElement('span'); costLabel.className = 'field-static-label'; costLabel.textContent = 'Costo calculado';
    const costOutput = document.createElement('output'); costOutput.className = 'cost-line-total'; costOutput.textContent = '₡0'; costOutput.dataset.role = 'line-cost'; cost.append(costLabel, costOutput);
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'remove-row'; remove.title = 'Quitar'; remove.setAttribute('aria-label', 'Quitar ingrediente'); remove.textContent = '×';
    remove.addEventListener('click', () => { row.remove(); update(); });
    row.append(name.wrap, price.wrap, content.wrap, units, used.wrap, cost, remove);
    units.append(unitsLabel, select); host.append(row);
    return row;
  };

  const collect = () => [...host.querySelectorAll('[data-cost-row]')].map(row => ({
    row,
    name: row.querySelector('[data-role="name"]').value.trim(),
    price: Math.max(0, number(row.querySelector('[data-role="price"]').value)),
    content: Math.max(0, number(row.querySelector('[data-role="content"]').value)),
    unit: row.querySelector('[data-role="unit"]').value,
    used: Math.max(0, number(row.querySelector('[data-role="used"]').value))
  })).map(item => ({ ...item, cost: item.content > 0 ? (item.price / item.content) * item.used : 0 }));

  const cents = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
  const update = () => {
    const inputLines = collect();
    const servingsValue = number($('#batch-servings').value);
    const servings = Math.max(0, servingsValue);
    const other = Math.max(0, number($('#other-cost').value));
    const sale = Math.max(0, number($('#sale-price').value));
    const result = FCRMath.calculateCost({ lines: inputLines, otherCosts: other, servings, salePrice: sale });
    const lines = result.lines;
    const ingredients = result.ingredients;
    const batchTotal = result.batchTotal;
    const perServing = result.perServing;
    lines.forEach(line => line.row.querySelector('[data-role="line-cost"]').textContent = money(line.cost));
    $('#batch-servings').setAttribute('aria-invalid', String(servingsValue <= 0));
    document.querySelector('#batch-servings').classList.toggle('input-invalid', servingsValue <= 0);
    document.querySelector('#cost-per-serving').textContent = money(cents(perServing));
    document.querySelector('#cost-serving-count').textContent = format(servings, 2);
    document.querySelector('#cost-batch-total').textContent = money(cents(batchTotal));
    document.querySelector('#cost-ingredients-total').textContent = money(cents(ingredients));
    const saleField = $('#sale-price');
    saleField.setAttribute('aria-invalid', String(sale > 0 && sale < 0));
    if (sale > 0 && perServing > 0) {
      document.querySelector('#cost-difference').textContent = money(cents(result.difference));
      document.querySelector('#cost-ratio').textContent = `${format(result.costToSalePercent, 1)}%`;
      document.querySelector('#cost-summary').textContent = `Costeo directo: ${money(cents(perServing))} por porción, usando ${format(lines.length, 0)} línea(s) y ${format(servings, 2)} porción(es). La diferencia no incluye costos que no hayas ingresado.`;
    } else {
      document.querySelector('#cost-difference').textContent = '—';
      document.querySelector('#cost-ratio').textContent = '—';
      document.querySelector('#cost-summary').textContent = `Costo directo calculado: ${money(cents(perServing))} por porción y ${money(cents(batchTotal))} por lote. No se ha ingresado un precio de venta.`;
    }
    return { lines, ingredients, other, batchTotal, servings, perServing, sale, mode };
  };

  const presetFromPrice = (value) => {
    const select = $('#strawberry-price-preset');
    select.value = presets[value] ? String(value) : 'custom';
  };
  const strawberryRow = () => [...host.querySelectorAll('[data-cost-row]')].find(row => row.querySelector('[data-role="name"]').value.trim().toLocaleLowerCase('es-CR') === 'fresa congelada');
  const setPreset = (row, value) => {
    if (!row) return;
    row.querySelector('[data-role="price"]').value = String(value);
    row.dataset.preset = String(value);
    update();
  };

  host.addEventListener('input', event => {
    const row = event.target.closest('[data-cost-row]');
    if (row && event.target.matches('[data-role="price"]')) presetFromPrice(number(event.target.value));
    if (row && event.target.matches('[data-role="name"]') && row.dataset.preset) delete row.dataset.preset;
    update();
  });
  host.addEventListener('change', update);
  ['batch-servings', 'other-cost', 'sale-price', 'recipe-name'].forEach(id => $(`#${id}`).addEventListener('input', update));
  $('#add-cost-row').addEventListener('click', () => { const row = addRow(); row.querySelector('[data-role="name"]').focus(); update(); });

  $('#strawberry-price-preset').addEventListener('change', event => {
    const row = strawberryRow();
    if (event.target.value === 'custom') {
      if (row) row.querySelector('[data-role="price"]').focus();
      return;
    }
    if (!row) { ToolKit.showToast('Añade una línea llamada “Fresa congelada” para aplicar el precio de referencia.'); return; }
    setPreset(row, event.target.value);
    ToolKit.showToast('Precio de referencia aplicado; edita la línea según tu compra.');
  });

  document.querySelectorAll('[data-cost-mode]').forEach(button => button.addEventListener('click', () => {
    mode = button.dataset.costMode;
    document.querySelectorAll('[data-cost-mode]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    ToolKit.showToast(mode === 'home' ? 'Costeo doméstico seleccionado.' : 'Costeo profesional seleccionado.');
  }));

  $('#download-cost').addEventListener('click', () => {
    const result = update();
    const name = $('#recipe-name').value.trim() || 'Receta';
    const rows = [['Costeo de receta', name], ['Modo', mode === 'home' ? 'Hogar' : 'Negocio'], [], ['Ingrediente', 'Precio del empaque (CRC)', 'Contenido del empaque', 'Unidad', 'Cantidad usada', 'Costo calculado (CRC)']];
    result.lines.filter(line => line.name || line.price || line.used).forEach(line => rows.push([line.name, line.price, line.content, line.unit, line.used, cents(line.cost)]));
    rows.push([], ['Resumen', 'Valor'], ['Costo ingredientes (CRC)', cents(result.ingredients)], ['Otros costos ingresados (CRC)', cents(result.other)], ['Costo directo del lote (CRC)', cents(result.batchTotal)], ['Porciones del lote', result.servings], ['Costo directo por porción (CRC)', cents(result.perServing)]);
    if (result.sale > 0) rows.push(['Precio venta ingresado por porción (CRC)', result.sale], ['Diferencia aritmética por porción (CRC)', cents(result.sale - result.perServing)], ['Costo respecto a venta (%)', result.sale > 0 ? cents((result.perServing / result.sale) * 100) : 0]);
    ToolKit.downloadCsv(rows, 'costeo-de-receta.csv');
  });

  $('#send-cost-to-request').addEventListener('click', () => {
    const result = update();
    const draft = {
      source: 'costing', mode, recipeName: $('#recipe-name').value.trim(),
      costPerServing: cents(result.perServing), batchTotal: cents(result.batchTotal), servings: result.servings,
      lines: result.lines.filter(line => line.name || line.price || line.used).map(line => ({ name: line.name, used: line.used, unit: line.unit }))
    };
    try { sessionStorage.setItem('fcr_request_draft', JSON.stringify(draft)); } catch (_error) {}
    window.location.href = '../solicitud/';
  });

  const initial = addRow({ name: 'Fresa congelada', price: 13000, content: 5000, unit: 'g', used: '' });
  initial.dataset.preset = '13000';
  $('#strawberry-price-preset').value = '13000';
  update();
})();
