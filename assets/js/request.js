(() => {
  if (!window.ToolKit || !window.FCRMath) return;
  const $ = (selector) => document.querySelector(selector);
  const number = ToolKit.number;
  const format = ToolKit.format;
  const money = (value) => ToolKit.crc(value, 0);
  const homeRowsHost = $('#home-rows');
  let homeRowId = 0;
  let mode = 'business';
  let importedDraft = null;

  const setText = (selector, text) => { const node = $(selector); if (node) node.textContent = text; };
  const field = ({ id, label, value = '', placeholder = '', type = 'text' }) => {
    const wrap = document.createElement('div'); wrap.className = 'field';
    const lab = document.createElement('label'); lab.htmlFor = id; lab.textContent = label;
    const input = document.createElement('input'); input.className = 'input'; input.id = id; input.type = type; input.value = value; input.placeholder = placeholder; input.autocomplete = 'off';
    if (type === 'number') { input.min = '0'; input.step = '0.01'; input.inputMode = 'decimal'; }
    wrap.append(lab, input);
    return { wrap, input };
  };

  const addHomeRow = (values = {}) => {
    homeRowId += 1;
    const id = `home-item-${homeRowId}`;
    const row = document.createElement('div'); row.className = 'line-item home-line-item'; row.dataset.homeRow = String(homeRowId);
    const item = field({ id: `${id}-name`, label: 'Artículo', value: values.name || '', placeholder: 'Ej. fresas, avena…' }); item.input.maxLength = 90; item.input.dataset.role = 'name';
    const amount = field({ id: `${id}-amount`, label: 'Cantidad', value: values.amount ?? '', placeholder: 'Cantidad', type: 'number' }); amount.input.dataset.role = 'amount';
    const unitWrap = document.createElement('div'); unitWrap.className = 'field';
    const unitLabel = document.createElement('label'); unitLabel.htmlFor = `${id}-unit`; unitLabel.textContent = 'Unidad';
    const unit = document.createElement('select'); unit.id = `${id}-unit`; unit.className = 'select'; unit.dataset.role = 'unit';
    [['unidades', 'unidades'], ['g', 'g'], ['kg', 'kg'], ['ml', 'ml'], ['L', 'L'], ['paquetes', 'paquetes'], ['al gusto', 'al gusto']].forEach(([value, label]) => { const option = document.createElement('option'); option.value = value; option.textContent = label; unit.append(option); });
    unit.value = values.unit || 'unidades'; unitWrap.append(unitLabel, unit);
    const note = field({ id: `${id}-note`, label: 'Nota (opcional)', value: values.note || '', placeholder: 'Marca o preferencia' }); note.input.maxLength = 90; note.input.dataset.role = 'note';
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'remove-row'; remove.title = 'Quitar artículo'; remove.setAttribute('aria-label', 'Quitar artículo'); remove.textContent = '×';
    remove.addEventListener('click', () => { row.remove(); update(); });
    row.append(item.wrap, amount.wrap, unitWrap, note.wrap, remove);
    homeRowsHost.append(row);
    return row;
  };

  const collectHomeItems = () => [...homeRowsHost.querySelectorAll('[data-home-row]')].map(row => ({
    name: row.querySelector('[data-role="name"]').value.trim(),
    amount: Math.max(0, number(row.querySelector('[data-role="amount"]').value)),
    unit: row.querySelector('[data-role="unit"]').value,
    note: row.querySelector('[data-role="note"]').value.trim()
  })).filter(item => item.name || item.amount || item.note);

  const currentPrice = () => {
    const choice = $('#price-reference').value;
    if (choice === 'custom') return Math.max(0, number($('#custom-price').value));
    return Math.max(0, number(choice));
  };

  const qualification = (packs, pattern, frequency) => {
    const status = FCRMath.b2bVolumeStatus(packs, pattern, frequency);
    const messages = {
      'invalid-quantity': { qualified: false, message: 'Ingresa un número entero igual o mayor que cero.' },
      'first-qualified': { qualified: true, message: 'El primer pedido indicado coincide con el criterio de referencia de 3 packs (15 kg) o más. La aprobación y condiciones deben confirmarse.' },
      'first-below': { qualified: false, message: 'El primer pedido indicado está por debajo del criterio de referencia de 3 packs (15 kg). Puedes enviar la consulta de todas formas.' },
      'weekly-qualified': { qualified: true, message: 'La cantidad y frecuencia indicadas coinciden con el criterio de referencia de al menos 1 pack por semana. Confirma la programación y condiciones.' },
      'weekly-below': { qualified: false, message: 'Ingresa al menos 1 pack por semana para que coincida con el criterio de recurrencia de referencia.' },
      'frequency-not-weekly': { qualified: false, message: 'La frecuencia elegida no es semanal; por eso no coincide con el criterio de recurrencia semanal. Puedes enviar la consulta de todas formas.' },
      'other-repeat': { qualified: false, message: 'Este tipo de recompra no está marcado como una programación semanal ni como primer pedido consolidado. Puedes solicitar información igualmente.' }
    };
    return messages[status] || messages['invalid-quantity'];
  };

  const buildBusinessMessage = (packs, unitPrice, subtotal, qual) => {
    const business = $('#business-name').value.trim();
    const contact = $('#business-contact').value.trim();
    const zone = $('#business-zone').value.trim();
    const type = $('#business-type').value;
    const pattern = $('#order-pattern').value;
    const freq = $('#order-frequency').value;
    const patternLabel = pattern === 'first' ? 'Primer pedido consolidado' : pattern === 'recurring' ? 'Compra recurrente programada' : 'Recompra sin programación semanal';
    const freqLabel = pattern === 'recurring' ? `Frecuencia: ${freq === 'weekly' ? 'semanal' : freq === 'fortnightly' ? 'cada dos semanas' : 'mensual'}` : '';
    const planningDetails = importedDraft?.source === 'planner' ? [
      `Base del cálculo: planificador · ${importedDraft.period || 'periodo ingresado'} · ${format(number(importedDraft.grossKg), 2)} kg brutos · ${format(number(importedDraft.netKg), 2)} kg netos`,
      ...(Array.isArray(importedDraft.rows) ? importedDraft.rows.filter(row => row.name || row.grams || row.servings).map(row => `${row.name || 'Preparación'}: ${format(number(row.grams), 1)} g × ${format(number(row.servings), 0)} porciones`) : [])
    ] : [];
    const lines = [
      'Consulta de compra · Fresa de Costa Rica',
      `Tipo de operación: ${type}`,
      business ? `Negocio: ${business}` : '',
      contact ? `Contacto: ${contact}` : '',
      zone ? `Zona: ${zone}` : '',
      'Producto consultado: fresa congelada en pack de 5 kg',
      `Cantidad solicitada: ${format(packs, 0)} pack(s) · ${format(packs * 5, 0)} kg`,
      ...planningDetails,
      `Tipo de compra: ${patternLabel}`, 
      freqLabel,
      unitPrice > 0 ? `Referencia seleccionada: ${money(unitPrice)} por pack` : '',
      unitPrice > 0 ? `Subtotal matemático de referencia: ${money(subtotal)}` : '',
      unitPrice > 0 && $('#price-reference').value === '11000' ? 'Precio cliente frecuente seleccionado; confirmar elegibilidad y vigencia.' : '',
      unitPrice > 0 && $('#price-reference').value === '13000' ? 'Precio estándar seleccionado como referencia; confirmar vigencia.' : '',
      $('#price-reference').value === 'custom' && unitPrice > 0 ? 'El precio personalizado fue ingresado por quien prepara la consulta; no es una tarifa confirmada.' : '',
      $('#business-whatsapp').value.trim() ? `WhatsApp de contacto: ${$('#business-whatsapp').value.trim()}` : '',
      $('#business-email').value.trim() ? `Correo de contacto: ${$('#business-email').value.trim()}` : '',
      $('#business-notes').value.trim() ? `Notas: ${$('#business-notes').value.trim()}` : '',
      '',
      `Indicador de volumen: ${qual.qualified ? 'coincide con un criterio de referencia sujeto a confirmación' : 'no coincide actualmente con los criterios de volumen configurados'}.`,
      'Esta consulta no es una cotización ni confirma elegibilidad, precio aplicable, inventario, entrega o fecha. Por favor confirmar las condiciones vigentes.'
    ].filter(Boolean);
    return lines.join('\n');
  };

  const buildHomeMessage = () => {
    const items = collectHomeItems();
    const lines = [
      `Lista de compra · ${$('#home-title').value.trim() || 'Hogar'}`,
      $('#home-date').value.trim() ? `Periodo: ${$('#home-date').value.trim()}` : '',
      '', 'Artículos:',
      ...(items.length ? items.map(item => `- ${item.name || 'Artículo'}${item.amount ? `: ${format(item.amount, 2)} ${item.unit}` : ''}${item.note ? ` · ${item.note}` : ''}`) : ['- Añade los artículos y cantidades que necesitas.']),
      $('#home-notes').value.trim() ? `\nNotas: ${$('#home-notes').value.trim()}` : '',
      '', 'Cantidades escritas por quien prepara la lista. No se consultaron precios ni existencias.'
    ].filter(Boolean);
    return lines.join('\n');
  };

  const update = () => {
    const businessForm = $('#business-form');
    const homeForm = $('#home-form');
    const business = mode === 'business';
    businessForm.classList.toggle('hidden', !business);
    homeForm.classList.toggle('hidden', business);
    $('#business-summary-card').classList.toggle('hidden', !business);
    $('#qualification').classList.toggle('hidden', !business);
    $('#price-estimate-grid').classList.toggle('hidden', !business);
    $('#business-actions').classList.toggle('hidden', !business);
    const textArea = $('#generated-message');
    let text;
    if (business) {
      const packInput = $('#business-packs');
      const rawPacks = number(packInput.value);
      const integerValid = rawPacks >= 0 && Number.isInteger(rawPacks);
      packInput.setAttribute('aria-invalid', String(!integerValid));
      const packs = integerValid ? rawPacks : 0;
      const pattern = $('#order-pattern').value;
      const frequency = $('#order-frequency').value;
      $('#frequency-field').classList.toggle('hidden', pattern !== 'recurring');
      const priceChoice = $('#price-reference').value;
      $('#custom-price').disabled = priceChoice !== 'custom';
      if (priceChoice === 'custom') $('#custom-price').setAttribute('aria-invalid', String(number($('#custom-price').value) <= 0));
      else $('#custom-price').removeAttribute('aria-invalid');
      const unitPrice = currentPrice();
      const subtotal = packs * unitPrice;
      const qual = qualification(packs, pattern, frequency);
      setText('#request-kg', format(packs * 5, 0));
      setText('#request-pack-count', format(packs, 0));
      setText('#request-unit-price', unitPrice > 0 ? money(unitPrice) : '—');
      setText('#request-subtotal', unitPrice > 0 ? money(subtotal) : '—');
      const qualNode = $('#qualification');
      qualNode.classList.toggle('is-muted', !qual.qualified);
      qualNode.textContent = (integerValid ? qual.message : 'Ingresa un número entero de packs para preparar el resumen.') + ' No confirma precio, existencia ni entrega.';
      text = buildBusinessMessage(packs, unitPrice, subtotal, qual);
      if (!integerValid) text = `Revisa el número de packs: debe ser un número entero igual o mayor que cero.\n\n${text}`;
      const whatsapp = $('#whatsapp-request');
      whatsapp.href = `https://wa.me/50660651612?text=${encodeURIComponent(text)}`;
      whatsapp.setAttribute('aria-label', 'Abrir WhatsApp con el resumen de solicitud');
    } else {
      text = buildHomeMessage();
    }
    textArea.value = text;
  };

  document.querySelectorAll('[data-request-mode]').forEach(button => button.addEventListener('click', () => {
    mode = button.dataset.requestMode;
    document.querySelectorAll('[data-request-mode]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    update();
    ToolKit.showToast(mode === 'home' ? 'Lista para hogar seleccionada.' : 'Solicitud de negocio seleccionada.');
  }));

  $('#add-home-row').addEventListener('click', () => { const row = addHomeRow(); row.querySelector('[data-role="name"]').focus(); update(); });
  homeRowsHost.addEventListener('input', update);
  homeRowsHost.addEventListener('change', update);
  $('#business-form').addEventListener('input', update);
  $('#business-form').addEventListener('change', update);
  $('#home-form').addEventListener('input', update);
  $('#home-form').addEventListener('change', update);
  $('#copy-request').addEventListener('click', () => ToolKit.copy($('#generated-message').value, 'Resumen copiado.'));
  $('#download-request').addEventListener('click', () => {
    const filename = mode === 'home' ? 'lista-de-compra-hogar.txt' : 'consulta-de-compra.txt';
    const blob = new Blob(['\ufeff', $('#generated-message').value], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  });
  $('#reset-request').addEventListener('click', () => {
    document.querySelectorAll('#business-form input, #business-form textarea').forEach(input => { if (input.type === 'number') input.value = input.id === 'business-packs' ? '1' : ''; else input.value = ''; });
    $('#business-type').selectedIndex = 0; $('#order-pattern').value = 'first'; $('#order-frequency').value = 'weekly';
    $('#price-reference').value = '13000'; $('#custom-price').value = '';
    $('#home-title').value = 'Compra de la casa'; $('#home-date').value = ''; $('#home-notes').value = '';
    homeRowsHost.replaceChildren(); homeRowId = 0; addHomeRow();
    mode = 'business';
    document.querySelectorAll('[data-request-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.requestMode === 'business')));
    try { sessionStorage.removeItem('fcr_request_draft'); } catch (_error) {}
    importedDraft = null; $('#import-notice').hidden = true; update(); ToolKit.showToast('Formulario reiniciado.');
  });

  const loadDraft = () => {
    try {
      const raw = sessionStorage.getItem('fcr_request_draft');
      if (raw) importedDraft = JSON.parse(raw);
    } catch (_error) { importedDraft = null; }
    if (!importedDraft || typeof importedDraft !== 'object') return;
    $('#import-notice').hidden = false;
    if (importedDraft.source === 'planner') {
      const plannerPacks = Math.max(0, number(importedDraft.packs));
      const netKg = Math.max(0, number(importedDraft.netKg));
      const packSize = Math.max(0, number(importedDraft.packSizeKg)) || 5;
      const ingredient = String(importedDraft.ingredient || 'Fresa congelada');
      const isStrawberry = /fresa congelada/i.test(ingredient);
      const homeCanUsePackCount = isStrawberry && Math.abs(packSize - 5) < 0.001;
      const businessPacks = isStrawberry ? FCRMath.packsForKilograms(netKg, 5) : 0;
      $('#business-packs').value = String(businessPacks);
      homeRowsHost.replaceChildren(); homeRowId = 0;
      addHomeRow({
        name: ingredient,
        amount: homeCanUsePackCount ? plannerPacks : netKg,
        unit: homeCanUsePackCount ? 'paquetes' : 'kg',
        note: isStrawberry
          ? `${format(netKg, 2)} kg netos · ${format(plannerPacks, 0)} pack(s) de ${format(packSize, 2)} kg estimados`
          : 'Cantidad neta estimada por el planificador'
      });
      mode = importedDraft.mode === 'home' ? 'home' : 'business';
      let importText = `Importamos ${format(netKg, 2)} kg netos para “${ingredient}” desde tu planificador.`;
      if (isStrawberry) importText += ` En negocio, se redondeó a ${format(businessPacks, 0)} pack(s) de 5 kg.`;
      else importText += ' La solicitud comercial de esta página es solo para fresa congelada en pack de 5 kg; ajusta el volumen antes de enviarla.';
      $('#import-notice-text').textContent = mode === 'home' ? `${importText} También se agregó a la lista de hogar.` : importText;
      if (!isStrawberry) $('#business-notes').value = `El planificador calculó ${format(netKg, 2)} kg de “${ingredient}”. Ajustar la cantidad comercial de fresa congelada en packs de 5 kg antes de compartir.`;
      document.querySelectorAll('[data-request-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.requestMode === mode)));
    } else if (importedDraft.source === 'costing') {
      mode = importedDraft.mode === 'home' ? 'home' : 'business';
      const description = `Costeo relacionado: ${importedDraft.recipeName || 'receta'} · ${money(number(importedDraft.costPerServing))}/porción · lote ${money(number(importedDraft.batchTotal))} para ${format(number(importedDraft.servings), 2)} porción(es).`;
      if (mode === 'home') $('#home-notes').value = `${description} Agrega por separado los ingredientes y cantidades que quieres comprar.`;
      else $('#business-notes').value = description;
      $('#import-notice-text').textContent = 'Importamos el resumen del costeo. No es una cantidad de compra: agrega los artículos o packs que necesitas antes de compartir.';
      document.querySelectorAll('[data-request-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.requestMode === mode)));
    }
    try { sessionStorage.removeItem('fcr_request_draft'); } catch (_error) {}
  };

  addHomeRow();
  loadDraft();
  update();
})();
