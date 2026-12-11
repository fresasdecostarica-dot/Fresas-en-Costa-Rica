(() => {
  const rowsHost = document.querySelector('#demand-rows');
  const form = document.querySelector('#demand-form');
  if (!rowsHost || !form || !window.ToolKit || !window.FCRMath) return;
  const $ = (selector) => document.querySelector(selector);
  const number = ToolKit.number;
  const format = ToolKit.format;
  let rowCount = 0;
  let mode = 'business';

  const periodName = () => $('#demand-period').value === 'month' ? 'mes' : 'semana';
  const field = ({ id, label, type = 'number', placeholder = '', value = '', min = '0', step = '0.01', inputmode = 'decimal', max }) => {
    const wrap = document.createElement('div');
    wrap.className = 'field';
    const lab = document.createElement('label'); lab.htmlFor = id; lab.textContent = label;
    const input = document.createElement('input');
    input.className = 'input'; input.id = id; input.type = type; input.placeholder = placeholder; input.value = value;
    if (type === 'number') { input.min = min; input.step = step; input.inputMode = inputmode; if (max) input.max = max; }
    wrap.append(lab, input);
    return { wrap, input };
  };

  const addRow = (values = {}) => {
    rowCount += 1;
    const id = `demand-${rowCount}`;
    const row = document.createElement('div');
    row.className = 'line-item demand-line-item';
    row.dataset.row = String(rowCount);
    const name = field({ id: `${id}-name`, label: 'Preparación o plato', type: 'text', placeholder: 'Ej. batido, postre…', value: values.name || '' });
    name.input.maxLength = 80; name.input.autocomplete = 'off'; name.input.dataset.role = 'name';
    const grams = field({ id: `${id}-grams`, label: 'g de insumo / porción', placeholder: 'Medido', value: values.grams || '', step: '0.1' });
    grams.input.dataset.role = 'grams';
    const servings = field({ id: `${id}-servings`, label: `Porciones / ${periodName()}`, placeholder: 'Previstas', value: values.servings || '', min: '0', step: '1' });
    servings.input.dataset.role = 'servings';
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'remove-row';
    remove.setAttribute('aria-label', 'Quitar esta preparación'); remove.title = 'Quitar'; remove.textContent = '×';
    remove.addEventListener('click', () => { row.remove(); update(); });
    row.append(name.wrap, grams.wrap, servings.wrap, remove);
    rowsHost.append(row);
    return row;
  };

  const setText = (selector, value) => { const node = $(selector); if (node) node.textContent = value; };
  const getData = () => [...rowsHost.querySelectorAll('[data-row]')].map(row => ({
    name: row.querySelector('[data-role="name"]').value.trim(),
    grams: Math.max(0, number(row.querySelector('[data-role="grams"]').value)),
    servings: Math.max(0, number(row.querySelector('[data-role="servings"]').value))
  }));

  const update = () => {
    const period = periodName();
    rowsHost.querySelectorAll('[data-role="servings"]').forEach(input => {
      const label = rowsHost.querySelector(`label[for="${input.id}"]`);
      if (label) label.textContent = `Porciones / ${period}`;
    });
    const rows = getData();
    const packSize = number($('#pack-size').value);
    const stockKg = Math.max(0, number($('#stock-kg').value));
    const buffer = Math.min(300, Math.max(0, number($('#buffer-percent').value)));
    const demand = FCRMath.calculateDemand({ rows, stockKg, packSizeKg: packSize, bufferPercent: buffer });
    const grossG = demand.grossGrams;
    const hasInput = rows.some(row => row.name || row.grams > 0 || row.servings > 0);
    const packField = $('#pack-size');
    const validPack = demand.valid;
    packField.setAttribute('aria-invalid', String(!validPack));
    setText('#period-label', `Periodo: ${period}`);
    setText('#result-gross-g', format(grossG, 0));
    setText('#result-gross-kg', format(demand.grossKg, 2));
    setText('#result-buffer', format(demand.bufferPercent, 0));
    setText('#result-pack-size', `De ${format(packSize, 2)} kg`);

    if (!validPack) {
      setText('#result-net-kg', '—'); setText('#result-packs', '—'); setText('#result-leftover', '—');
      setText('#demand-summary', 'Ingresa una presentación mayor que cero para redondear los packs.');
      return { rows, grossG, grossKg: demand.grossKg, netKg: 0, packs: 0, leftKg: 0, packSize, stockKg, buffer, period, valid: false };
    }
    const bufferedKg = demand.bufferedKg;
    const netKg = demand.netKg;
    const packs = demand.packs;
    const leftKg = demand.leftoverKg;
    setText('#result-net-kg', format(netKg, 2));
    setText('#result-packs', format(packs, 0));
    setText('#result-leftover', format(leftKg, 2));
    let summary;
    if (!hasInput) summary = 'Agrega al menos una receta y tus cantidades para generar el resumen.';
    else if (netKg === 0) summary = `Con los datos ingresados, el stock cubre la demanda estimada de ${format(bufferedKg, 2)} kg.`;
    else summary = `${format(netKg, 2)} kg netos para ${period}; se redondean a ${format(packs, 0)} pack(s) de ${format(packSize, 2)} kg.`;
    setText('#demand-summary', summary);
    return { rows, grossG, grossKg: grossG / 1000, bufferedKg, netKg, packs, leftKg, packSize, stockKg, buffer, period, valid: true };
  };

  const summaryText = (result) => {
    const ingredient = $('#ingredient-name').value.trim() || 'Insumo';
    const modeName = mode === 'home' ? 'Hogar' : 'Negocio';
    const lines = result.rows.filter(row => row.name || row.grams || row.servings).map(row => `- ${row.name || 'Preparación'}: ${format(row.grams, 1)} g × ${format(row.servings, 0)} porciones = ${format(row.grams * row.servings, 0)} g`);
    return [
      `Plan de demanda · ${modeName}`,
      `Insumo: ${ingredient}`,
      `Periodo: ${result.period}`,
      ...lines,
      `Consumo bruto: ${format(result.grossKg, 2)} kg`,
      `Stock ingresado: ${format(result.stockKg, 2)} kg`,
      `Colchón definido: ${format(result.buffer, 0)}%`,
      `Necesidad neta: ${format(result.netKg, 2)} kg`,
      `Presentación de cálculo: ${format(result.packSize, 2)} kg/pack`,
      `Packs redondeados: ${format(result.packs, 0)}`,
      `Capacidad sobrante después de redondear: ${format(result.leftKg, 2)} kg`,
      'Estimación basada solo en las cantidades ingresadas; no confirma inventario ni entrega.'
    ].join('\n');
  };

  rowsHost.addEventListener('input', update);
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  $('#add-demand-row').addEventListener('click', () => { const row = addRow(); row.querySelector('[data-role="name"]').focus(); update(); });
  $('#reset-demand').addEventListener('click', () => {
    form.reset();
    rowsHost.replaceChildren(); rowCount = 0; addRow();
    document.querySelectorAll('[data-mode]').forEach(button => {
      const active = button.dataset.mode === 'business'; button.setAttribute('aria-pressed', String(active));
    });
    mode = 'business'; update(); ToolKit.showToast('Cálculo reiniciado.');
  });
  document.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => {
    mode = button.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    ToolKit.showToast(mode === 'home' ? 'Modo hogar seleccionado.' : 'Modo negocio seleccionado.');
  }));
  $('#download-demand').addEventListener('click', () => {
    const result = update();
    const records = [['Tipo', 'Preparación', 'Gramos por porción', `Porciones por ${result.period}`, 'Gramos del periodo']];
    result.rows.filter(row => row.name || row.grams || row.servings).forEach(row => records.push([mode === 'home' ? 'Hogar' : 'Negocio', row.name, row.grams, row.servings, row.grams * row.servings]));
    records.push([], ['Resumen', 'Valor'], ['Consumo bruto (kg)', result.grossKg], ['Stock ingresado (kg)', result.stockKg], ['Colchón definido (%)', result.buffer], ['Necesidad neta (kg)', result.netKg], ['Tamaño de pack (kg)', result.packSize], ['Packs redondeados', result.packs], ['Capacidad sobrante (kg)', result.leftKg]);
    ToolKit.downloadCsv(records, 'plan-de-demanda.csv');
  });
  $('#send-to-request').addEventListener('click', () => {
    const result = update();
    const draft = {
      source: 'planner', mode, ingredient: $('#ingredient-name').value.trim() || 'Fresa congelada',
      period: result.period, grossKg: result.grossKg, netKg: result.netKg, packs: result.packs,
      packSizeKg: result.packSize, rows: result.rows.filter(row => row.name || row.grams || row.servings)
    };
    try { sessionStorage.setItem('fcr_request_draft', JSON.stringify(draft)); } catch (_error) {}
    window.location.href = '../solicitud/';
  });
  addRow();
  update();
})();
