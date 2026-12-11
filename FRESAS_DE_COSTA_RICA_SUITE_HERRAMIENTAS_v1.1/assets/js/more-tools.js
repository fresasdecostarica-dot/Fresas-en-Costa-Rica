(() => {
  const app = document.querySelector('[data-extra-tool]');
  if (!app || !window.ToolKit) return;
  const $ = (selector) => document.querySelector(selector);
  const n = ToolKit.number;
  const f = ToolKit.format;
  const money = value => ToolKit.crc(value, 0);
  const set = (selector, value) => { const node = $(selector); if (node) node.textContent = value; };
  const inputField = ({ id, label, type = 'number', value = '', placeholder = '', step = '0.01', min = '0', inputmode = 'decimal' }) => {
    const wrap = document.createElement('div'); wrap.className = 'field';
    const lab = document.createElement('label'); lab.htmlFor = id; lab.textContent = label;
    const input = document.createElement('input'); input.className = 'input'; input.id = id; input.type = type; input.value = value; input.placeholder = placeholder;
    if (type === 'number') { input.step = step; input.min = min; input.inputMode = inputmode; }
    wrap.append(lab, input); return { wrap, input };
  };
  const download = (rows, filename) => ToolKit.downloadCsv(rows, filename);
  const listen = (selectors, handler) => selectors.forEach(selector => { const node = $(selector); if (node) { node.addEventListener('input', handler); node.addEventListener('change', handler); } });
  const recipeScaler = () => {
    const host = $('#scale-rows'); let id = 0;
    const add = (initial = {}) => {
      id += 1; const row = document.createElement('div'); row.className = 'line-item scale-row'; row.dataset.scaleRow = String(id);
      const name = inputField({ id: `scale-name-${id}`, label: 'Ingrediente', type: 'text', placeholder: 'Ej. fresa congelada', value: initial.name || '' }); name.input.maxLength = 80; name.input.dataset.role = 'name';
      const qty = inputField({ id: `scale-qty-${id}`, label: 'Cantidad original', placeholder: 'Cantidad medida', value: initial.qty || '', step: '0.01' }); qty.input.dataset.role = 'qty';
      const unitWrap = document.createElement('div'); unitWrap.className = 'field';
      const label = document.createElement('label'); label.htmlFor = `scale-unit-${id}`; label.textContent = 'Unidad (se conserva)';
      const unit = document.createElement('select'); unit.id = `scale-unit-${id}`; unit.className = 'select'; unit.dataset.role = 'unit';
      [['g','g'],['kg','kg'],['ml','ml'],['L','L'],['unidades','unidades'],['cda','cda'],['cdta','cdta']].forEach(([v,t]) => { const o=document.createElement('option'); o.value=v; o.textContent=t; unit.append(o); });
      unit.value = initial.unit || 'g'; unitWrap.append(label, unit);
      const output = document.createElement('div'); output.className = 'field field-cost-result';
      const outputLabel = document.createElement('span'); outputLabel.className = 'field-static-label'; outputLabel.textContent = 'Nueva cantidad';
      const out = document.createElement('output'); out.className = 'cost-line-total'; out.dataset.role = 'result'; out.textContent = '—'; output.append(outputLabel, out);
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'remove-row'; remove.setAttribute('aria-label','Quitar ingrediente'); remove.textContent = '×'; remove.addEventListener('click',()=>{row.remove();update();});
      row.append(name.wrap, qty.wrap, unitWrap, output, remove); host.append(row); return row;
    };
    const update = () => {
      const base = n($('#scale-original').value), target = n($('#scale-target').value);
      const sourceRows = [...host.querySelectorAll('[data-scale-row]')].map(row => {
        const quantityField=row.querySelector('[data-role="qty"]');
        quantityField.setAttribute('aria-invalid',String(quantityField.value!==''&&n(quantityField.value)<0));
        return {name:row.querySelector('[data-role="name"]').value.trim(),quantity:quantityField.value,unit:row.querySelector('[data-role="unit"]').value,node:row};
      });
      const result = FCRMath.scaleRecipe({originalServings:$('#scale-original').value,targetServings:$('#scale-target').value,ingredients:sourceRows});
      const valid = result.valid;
      const factor = result.factor;
      $('#scale-original').setAttribute('aria-invalid',String(!(base>0)));
      $('#scale-target').setAttribute('aria-invalid',String(!(target>0)));
      set('#scale-factor',valid ? `${f(factor,3)}×` : '—');
      set('#scale-origin-label',valid ? `${f(base,0)} porciones` : 'Tu receta');
      set('#scale-target-label',valid ? `${f(target,0)} porciones` : 'Nueva tanda');
      const rows = result.ingredients.map(item => {
        const unit=item.unit;
        item.node.querySelector('[data-role="result"]').textContent = valid && item.quantity>0 ? `${f(item.adjustedQuantity,3)} ${unit}` : '—';
        return {name:item.name,qty:item.quantity,unit,newQty:item.adjustedQuantity};
      });
      set('#scale-summary',valid ? `Factor ${f(factor,3)}: ${f(base,0)} porciones originales → ${f(target,0)} deseadas. Las unidades no se convierten.` : 'Ingresa porciones originales y deseadas mayores que cero.');
      return {base,target,factor,rows,valid};
    };
    listen(['#scale-original','#scale-target'],update); host.addEventListener('input',update); host.addEventListener('change',update);
    $('#add-scale-row').addEventListener('click',()=>{const row=add();row.querySelector('[data-role="name"]').focus();});
    $('#download-scale').addEventListener('click',()=>{const r=update();download([['Porciones originales',r.base],['Porciones deseadas',r.target],['Factor',r.factor],[],['Ingrediente','Cantidad original','Unidad','Cantidad ajustada'],...r.rows.map(x=>[x.name,x.qty,x.unit,x.newQty])],'receta-escalada-fresa.csv');});
    $('#reset-scale').addEventListener('click',()=>{ $('#scale-original').value='';$('#scale-target').value='';host.replaceChildren();id=0;add();update();ToolKit.showToast('Escalador reiniciado.'); });
    add({name:'Fresa congelada'}); update();
  };

  const measuredYield = () => {
    const update = () => {
      const inputField=$('#yield-input-g');
      const usableField=$('#yield-usable-g');
      const costField=$('#yield-purchase-crc');
      const result=FCRMath.calculateMeasuredYield({inputGrams:inputField.value,usableGrams:usableField.value,purchaseCost:costField.value});
      const input=result.inputGrams??0;
      const usable=result.usableGrams??0;
      const purchase=result.purchaseCost??0;
      inputField.setAttribute('aria-invalid',String(inputField.value!==''&&input<=0));
      usableField.setAttribute('aria-invalid',String(usableField.value!==''&&(usable<0||usable>input)));
      costField.setAttribute('aria-invalid',String(costField.value!==''&&purchase<0));
      set('#yield-loss-g',result.valid?f(result.lossGrams,1):'—');
      set('#yield-percent',result.valid?`${f(result.yieldPercent,2)}%`:'—');
      set('#yield-loss-percent',result.valid?`${f(result.lossPercent,2)}%`:'—');
      set('#yield-price-kg',result.costPerUsableKg!==null?money(result.costPerUsableKg):'—');
      const message=inputField.value===''?'Ingresa el peso inicial que mediste.':input<=0?'El peso inicial debe ser mayor que cero.':usableField.value===''?'Ingresa el peso aprovechable medido; escribe 0 solo si el resultado útil fue realmente cero.':usable<0||usable>input?'El peso aprovechable debe estar entre cero y el peso inicial, usando la misma base y unidad.':result.valid?(usable===0?'Rendimiento medido de 0%: revisa si el peso útil fue cero. No se calcula costo por kg útil.':'Resultado basado solo en tu pesaje: no se aplica una merma de referencia.'):'Revisa los pesos ingresados.';
      set('#yield-summary',message);
      return {input:result.inputGrams??'',usable:result.usableGrams??'',purchase:result.purchaseCost??'',yieldPercent:result.valid?result.yieldPercent:'',loss:result.valid?result.lossGrams:'',costPerKg:result.costPerUsableKg};
    }; 
    listen(['#yield-input-g','#yield-usable-g','#yield-purchase-crc'],update);
    $('#download-yield').addEventListener('click',()=>{const r=update();download([['Peso inicial medido (g)',r.input],['Peso aprovechable medido (g)',r.usable],['Pérdida medida (g)',r.loss],['Rendimiento medido (%)',r.yieldPercent],['Costo de compra ingresado (CRC)',r.purchase],['Costo por kg útil (CRC)',r.costPerKg]],'rendimiento-medido-fresa.csv');});
    update();
  };

  const comparePrices = () => {
    const update = () => {
      const options = ['a','b','c'].map(key => {
        const name=$(`#compare-name-${key}`).value.trim()||`Opción ${key.toUpperCase()}`;
        const priceField=$(`#compare-price-${key}`);
        const weightField=$(`#compare-weight-${key}`);
        const yieldField=$(`#compare-yield-${key}`);
        const result=FCRMath.compareCostPerUsableKg({price:priceField.value,netGrams:weightField.value,yieldPercent:yieldField.value});
        priceField.setAttribute('aria-invalid',String(priceField.value!==''&&n(priceField.value)<0));
        weightField.setAttribute('aria-invalid',String(weightField.value!==''&&n(weightField.value)<=0));
        yieldField.setAttribute('aria-invalid',String(yieldField.value!==''&&(n(yieldField.value)<=0||n(yieldField.value)>100)));
        return {key,name,...result,price:result.price,packG:result.netGrams,yieldPct:result.yieldPercent,usableG:result.valid?result.usableGrams:null,pricePerKg:result.pricePerUsableKg};
      });
      options.forEach(item=>set(`#compare-result-${item.key}`,item.valid?`${money(item.pricePerKg)} / kg útil`:'Precio ≥ 0, peso > 0 y rendimiento medido > 0% hasta 100%.'));
      const valid = options.filter(x=>x.valid);
      const winner = valid.length ? valid.reduce((a,b)=>a.pricePerKg<=b.pricePerKg?a:b) : null;
      set('#compare-winner',winner?`${winner.name}: menor costo ingresado por kg útil (${money(winner.pricePerKg)}). Comparación matemática, no recomendación de compra.`:'Completa al menos una opción con precio, peso y rendimiento medido válido.');
      return {options,winner};
    };
    listen(['#compare-name-a','#compare-price-a','#compare-weight-a','#compare-yield-a','#compare-name-b','#compare-price-b','#compare-weight-b','#compare-yield-b','#compare-name-c','#compare-price-c','#compare-weight-c','#compare-yield-c'],update);
    $('#download-compare').addEventListener('click',()=>{const r=update();download([['Opción','Precio pack CRC','Peso pack (g)','Rendimiento medido (%)','Peso útil estimado (g)','Costo CRC/kg útil'],...r.options.map(x=>[x.name,x.price,x.packG,x.yieldPct,x.usableG,x.pricePerKg??''])], 'comparador-precio-fresa.csv');});
    update();
  };

  const eventPlanner = () => {
    const update = () => {
      const guestsField=$('#event-guests');
      const portionsField=$('#event-servings');
      const gramsField=$('#event-grams');
      const stockField=$('#event-stock');
      const packField=$('#event-pack-size');
      const result=FCRMath.calculateEventDemand({guests:guestsField.value,servingsPerGuest:portionsField.value,gramsPerServing:gramsField.value,stockKg:stockField.value,packSizeKg:packField.value});
      guestsField.setAttribute('aria-invalid',String(guestsField.value!==''&&n(guestsField.value)<=0));
      portionsField.setAttribute('aria-invalid',String(portionsField.value!==''&&n(portionsField.value)<=0));
      gramsField.setAttribute('aria-invalid',String(gramsField.value!==''&&n(gramsField.value)<=0));
      stockField.setAttribute('aria-invalid',String(stockField.value!==''&&n(stockField.value)<0));
      packField.setAttribute('aria-invalid',String(packField.value!==''&&n(packField.value)<=0));
      const guests=result.guests??0;
      const servingsPerGuest=result.servingsPerGuest??0;
      const gramsPerServing=result.gramsPerServing??0;
      const stockKg=result.stockKg;
      const packSize=n($('#event-pack-size').value);
      const servings=result.totalServings;
      const totalG=result.grossGrams;
      set('#event-servings-total',result.valid?f(servings,0):'—');set('#event-gross-kg',result.valid?f(totalG/1000,2):'—');
      set('#event-net-kg',result.valid?f(result.netKg,2):'—');set('#event-packs',result.valid?f(result.packs,0):'—');
      set('#event-summary',result.valid?`${f(servings,0)} porciones · ${f(result.netKg,2)} kg netos · ${f(result.packs,0)} pack(s) de ${f(packSize,2)} kg.`:'Ingresa invitados, porciones por persona, gramaje por porción y tamaño de pack válido; no se aplica una porción estándar.');
      return {guests,servingsPerGuest,gramsPerServing,servings,totalG,stockKg,packSize,result};
    };
    listen(['#event-guests','#event-servings','#event-grams','#event-stock','#event-pack-size'],update);
    $('#download-event').addEventListener('click',()=>{const r=update();download([['Invitados',r.guests],['Porciones por invitado',r.servingsPerGuest],['Total porciones',r.result.valid?r.servings:''],['Fresa por porción (g)',r.result.valid?r.gramsPerServing:''],['Consumo bruto (kg)',r.result.valid?r.totalG/1000:''],['Stock ingresado (kg)',r.stockKg],['Necesidad neta (kg)',r.result.valid?r.result.netKg:''],['Tamaño pack (kg)',r.packSize],['Packs redondeados',r.result.valid?r.result.packs:'']],'plan-evento-fresa.csv');});
    update();
  };

  const fruitPercent = () => {
    const update = () => {
      const strawberryField=$('#percent-strawberry-g');
      const otherField=$('#percent-other-g');
      const result=FCRMath.calculateMassPercentage({strawberryGrams:strawberryField.value,otherGrams:otherField.value});
      const bothEntered=strawberryField.value!==''&&otherField.value!=='';
      const zeroMix=bothEntered&&result.totalGrams===0;
      strawberryField.setAttribute('aria-invalid',String((strawberryField.value!==''&&n(strawberryField.value)<0)||zeroMix));
      otherField.setAttribute('aria-invalid',String((otherField.value!==''&&n(otherField.value)<0)||zeroMix));
      const total=result.totalGrams;
      const percent=result.percent;
      set('#percent-total-g',result.valid?`${f(total,1)} g`:'—');
      set('#percent-result',result.valid?`${f(percent,2)}%`:'—');
      set('#percent-per100',result.valid?`${f(percent,2)} g por cada 100 g de mezcla`:'—');
      set('#percent-summary',result.valid?'Proporción matemática en masa con las cantidades ingresadas. No determina requisitos de etiquetado ni constituye una declaración comercial.':'Ingresa ambos pesos medidos (puedes escribir 0 en “otros ingredientes” si corresponde) y verifica que la mezcla total sea mayor que cero.');
      return {strawberry:result.strawberryGrams,other:result.otherGrams,total:result.valid?total:'',percent:result.valid?percent:'',valid:result.valid};
    };
    listen(['#percent-strawberry-g','#percent-other-g'],update);
    $('#download-percent').addEventListener('click',()=>{const r=update();download([['Fresa (g)',r.strawberry],['Otros ingredientes (g)',r.other],['Masa total (g)',r.total],['Fresa (% masa)',r.percent]],'porcentaje-fresa-receta.csv');});
    update();
  };

  const labelMaker = () => {
    const render = () => {
      const host=$('#label-print-sheet');host.replaceChildren();
      const name=$('#label-name').value.trim()||'Fresa';
      const fields=[['Lote',$('#label-lot').value.trim()],['Peso neto',$('#label-weight').value.trim()],['Elaboración',$('#label-date').value],['Fecha indicada por ti',$('#label-useby').value],['Conservación ingresada',$('#label-storage').value.trim()],['Ubicación',$('#label-location').value.trim()],['Nota',$('#label-note').value.trim()]].filter(x=>x[1]);
      const copiesField=$('#label-copies');
      const rawCopies=n(copiesField.value);
      const invalidCopies=copiesField.value!==''&&(rawCopies<1||rawCopies>20||!Number.isInteger(rawCopies));
      copiesField.setAttribute('aria-invalid',String(invalidCopies));
      const copies=Math.max(1,Math.min(20,Math.floor(rawCopies||1)));
      for(let i=0;i<copies;i++){ 
        const card=document.createElement('article');card.className='sticker-label';
        const brand=document.createElement('span');brand.className='sticker-kicker';brand.textContent='ETIQUETA INTERNA · REGISTRO OPERATIVO';
        const title=document.createElement('h2');title.textContent=name;
        card.append(brand,title);
        fields.forEach(([label,value])=>{const line=document.createElement('p');const strong=document.createElement('b');strong.textContent=`${label}: `;const text=document.createElement('span');text.textContent=value;line.append(strong,text);card.append(line);});
        host.append(card);
      }
      set('#label-preview-count',`${copies} etiqueta(s) en vista previa${invalidCopies?' · Ingresa un entero de 1 a 20 para imprimir.':''}`);
    };
    listen(['#label-name','#label-lot','#label-weight','#label-date','#label-useby','#label-storage','#label-location','#label-note','#label-copies'],render);
    $('#print-labels').addEventListener('click',()=>{render();if($('#label-copies').getAttribute('aria-invalid')==='true'){ToolKit.showToast('Ingresa un número entero de copias entre 1 y 20.');return;}document.body.classList.add('printing-labels');window.print();window.setTimeout(()=>document.body.classList.remove('printing-labels'),300);});
    $('#reset-label').addEventListener('click',()=>{document.querySelectorAll('#label-form input,#label-form textarea').forEach(x=>x.value='');$('#label-copies').value='1';render();});
    render();
  };

  const inventory = () => {
    const key='fcr_strawberry_inventory_v1';let records=[];let storageWorks=true;
    try{const stored=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(stored))throw new Error('Invalid inventory data');records=stored.filter(item=>item&&typeof item==='object'&&item.kg!==null&&item.kg!==''&&Number.isFinite(Number(item.kg))&&Number(item.kg)>=0);}catch(_){records=[];storageWorks=false;}
    const save=()=>{try{localStorage.setItem(key,JSON.stringify(records));storageWorks=true;}catch(_){storageWorks=false;set('#inventory-status','El almacenamiento local del navegador no está disponible; exporta tus datos antes de cerrar.');}};
    const render=()=>{
      const host=$('#inventory-list');host.replaceChildren();
      records.sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
      const total=records.reduce((sum,r)=>sum+Math.max(0,Number(r.kg)||0),0);
      set('#inventory-total',`${f(total,2)} kg`);set('#inventory-count',f(records.length,0));
      if(!records.length){const empty=document.createElement('div');empty.className='empty-state';empty.textContent='No hay lotes guardados en este navegador. Añade un registro para empezar.';host.append(empty);}
      records.forEach(record=>{
        const row=document.createElement('article');row.className='inventory-record';
        const details=document.createElement('div');
        const title=document.createElement('strong');title.textContent=record.product||'Fresa';
        const small=document.createElement('small');small.textContent=[record.lot?`Lote ${record.lot}`:'Sin lote',record.date||'Sin fecha',record.location||'Sin ubicación'].join(' · ');
        const amount=document.createElement('b');amount.className='inventory-kg';amount.textContent=`${f(Number(record.kg)||0,2)} kg`;
        details.append(title,small);
        const controls=document.createElement('div');controls.className='inventory-controls';
        const qty=document.createElement('input');qty.className='input';qty.type='number';qty.min='0.01';qty.step='0.01';qty.placeholder='kg a retirar';qty.setAttribute('aria-label',`Cantidad en kg a retirar de ${record.product||'lote'}`);
        const use=document.createElement('button');use.type='button';use.className='button button-secondary button-small';use.textContent='Registrar uso';use.addEventListener('click',()=>{const used=n(qty.value);if(used<=0){ToolKit.showToast('Ingresa una cantidad positiva.');return;}if(used>(Number(record.kg)||0)+1e-9){ToolKit.showToast('La cantidad supera el saldo de este lote.');return;}record.kg=Math.max(0,(Number(record.kg)||0)-used);if(record.kg<1e-9)records=records.filter(x=>x.id!==record.id);save();render();});
        const remove=document.createElement('button');remove.type='button';remove.className='button button-quiet button-small';remove.textContent='Eliminar';remove.addEventListener('click',()=>{records=records.filter(x=>x.id!==record.id);save();render();});
        controls.append(qty,use,remove);row.append(details,amount,controls);host.append(row);
      });
      set('#inventory-status',storageWorks?'Los lotes se guardan solo en este navegador; no se sincronizan con otros dispositivos ni se envían a un servidor.':'El almacenamiento local no está disponible o contiene datos inválidos; trabaja en esta página y exporta un CSV antes de cerrarla.');
    };
    $('#inventory-form').addEventListener('submit',event=>{event.preventDefault();const kg=n($('#inv-kg').value);if(kg<=0){ToolKit.showToast('Ingresa un peso mayor que cero.');return;}records.push({id:`${Date.now()}-${Math.random().toString(16).slice(2)}`,product:$('#inv-product').value.trim()||'Fresa congelada',lot:$('#inv-lot').value.trim(),kg,date:$('#inv-date').value,location:$('#inv-location').value.trim()});save();render();$('#inv-kg').value='';$('#inv-lot').value='';ToolKit.showToast('Lote agregado al inventario local.');});
    $('#export-inventory').addEventListener('click',()=>download([['Producto','Lote','kg disponibles','Fecha de ingreso','Ubicación'],...records.map(x=>[x.product,x.lot,x.kg,x.date,x.location])],'inventario-fresa-local.csv'));
    $('#clear-inventory').addEventListener('click',()=>{if(!records.length)return;if(window.confirm('¿Eliminar todos los lotes guardados en este navegador? Esta acción no se puede deshacer.')){records=[];save();render();}});
    render();
  };

  const prepSchedule = () => {
    const update=()=>{
      const service=$('#prep-service').value;
      const lead=n($('#prep-lead-hours').value);
      const servings=n($('#prep-servings').value);
      const grams=n($('#prep-grams').value);
      const stock=n($('#prep-stock').value);
      const packSize=n($('#prep-pack').value);
      const fields={lead:$('#prep-lead-hours'),servings:$('#prep-servings'),grams:$('#prep-grams'),stock:$('#prep-stock'),pack:$('#prep-pack')};
      fields.lead.setAttribute('aria-invalid',String(fields.lead.value!==''&&lead<0));
      fields.servings.setAttribute('aria-invalid',String(fields.servings.value!==''&&servings<=0));
      fields.grams.setAttribute('aria-invalid',String(fields.grams.value!==''&&grams<=0));
      fields.stock.setAttribute('aria-invalid',String(fields.stock.value!==''&&stock<0));
      fields.pack.setAttribute('aria-invalid',String(fields.pack.value!==''&&packSize<=0));
      const schedule=FCRMath.calculatePrepSchedule({serviceAt:service,leadHours:fields.lead.value});
      const start=schedule.startAt;
      const d=FCRMath.calculateDemand({rows:[{grams,servings}],stockKg:stock,packSizeKg:packSize});
      const validDemand=fields.servings.value!==''&&servings>0&&fields.grams.value!==''&&grams>0&&stock>=0&&packSize>0&&d.valid;
      const when=start?new Intl.DateTimeFormat('es-CR',{dateStyle:'medium',timeStyle:'short'}).format(start):'—';
      set('#prep-start',when);set('#prep-required',validDemand?`${f(d.grossKg,2)} kg brutos`:'—');set('#prep-net',validDemand?`${f(d.netKg,2)} kg netos · ${f(d.packs,0)} pack(s)`:'—');
      set('#prep-summary',schedule.valid?`Hora de inicio calculada al restar ${f(lead,2)} horas del servicio. El plazo es el que ingresaste desde tu procedimiento interno; la herramienta no recomienda tiempos ni métodos de descongelación.`:'Indica hora de servicio y plazo de preparación definido por tu propio procedimiento.');
      return {service,lead,servings,grams,stock,packSize,start,d,schedule,validDemand};
    };
    listen(['#prep-service','#prep-lead-hours','#prep-servings','#prep-grams','#prep-stock','#prep-pack'],update);
    $('#download-prep').addEventListener('click',()=>{const r=update();download([['Servicio (fecha/hora)',r.service],['Plazo SOP ingresado (h)',r.lead],['Inicio calculado',r.start?new Intl.DateTimeFormat('es-CR',{dateStyle:'short',timeStyle:'short'}).format(r.start):''],['Porciones',r.validDemand?r.servings:''],['g por porción',r.validDemand?r.grams:''],['Stock (kg)',r.stock],['Necesidad neta (kg)',r.validDemand?r.d.netKg:''],['Packs calculados',r.validDemand?r.d.packs:'']],'plan-preparacion-fresa.csv');});
    update();
  };

  const temperatureLog = () => {
    const whenField=$('#temp-when');
    if(!whenField.value){const localNow=new Date();localNow.setMinutes(localNow.getMinutes()-localNow.getTimezoneOffset());whenField.value=localNow.toISOString().slice(0,16);}
    const key='fcr_temp_log_v1';let records=[];
    try{const stored=JSON.parse(localStorage.getItem(key)||'[]');records=Array.isArray(stored)?stored.filter(item=>item&&typeof item==='object'&&item.temp!==null&&item.temp!==''&&Number.isFinite(Number(item.temp))):[];}catch(_){records=[];}
    const range=()=>{const minField=$('#temp-min');const maxField=$('#temp-max');const both=minField.value!==''&&maxField.value!=='';const min=n(minField.value);const max=n(maxField.value);const invalidOrder=both&&min>max;minField.setAttribute('aria-invalid',String(invalidOrder));maxField.setAttribute('aria-invalid',String(invalidOrder));return{min,max,valid:both&&!invalidOrder,invalidOrder};};
    const save=()=>{try{localStorage.setItem(key,JSON.stringify(records));}catch(_){ToolKit.showToast('No se pudo guardar en este navegador; exporta el registro.');}};
    const render=()=>{
      const host=$('#temp-list');host.replaceChildren();const limits=range();
      set('#temp-range-state',limits.valid?`Intervalo ingresado por ti: ${f(limits.min,1)} a ${f(limits.max,1)} °C`:limits.invalidOrder?'El límite mínimo no puede superar al máximo; revisa el intervalo de tu procedimiento interno.':'Ingresa límites mínimos y máximos desde tu procedimiento interno; no hay valores preestablecidos.');
      if(!records.length){const empty=document.createElement('div');empty.className='empty-state';empty.textContent='No hay lecturas guardadas en este navegador.';host.append(empty);}
      records.slice().reverse().forEach(item=>{const row=document.createElement('div');row.className='temperature-record';const label=document.createElement('span');label.textContent=`${item.when||''} · ${item.place||'Equipo'} · Lote ${item.lot||'—'}`;const val=document.createElement('strong');val.textContent=`${f(Number(item.temp),1)} °C`;const state=document.createElement('small');const comparison=FCRMath.checkTemperatureRange({reading:item.temp,minimum:item.min,maximum:item.max});const hasSavedRange=comparison.valid;const within=comparison.within;state.textContent=hasSavedRange?(within?`Dentro del intervalo guardado (${f(comparison.minimum,1)} a ${f(comparison.maximum,1)} °C)`:`Fuera del intervalo guardado (${f(comparison.minimum,1)} a ${f(comparison.maximum,1)} °C) · revisar según tu procedimiento`):'Sin evaluar: no se guardó un intervalo válido al registrar esta lectura';state.className=hasSavedRange&&!within?'status-out':'';row.append(label,val,state);host.append(row);});
    };
    $('#temp-form').addEventListener('submit',event=>{event.preventDefault();const value=$('#temp-reading').value;if(value===''){ToolKit.showToast('Ingresa la lectura medida.');return;}const limits=range();records.push({when:$('#temp-when').value,place:$('#temp-place').value.trim(),lot:$('#temp-lot').value.trim(),temp:n(value),min:limits.valid?limits.min:null,max:limits.valid?limits.max:null});save();render();$('#temp-reading').value='';ToolKit.showToast('Lectura agregada al registro local.');});
    listen(['#temp-min','#temp-max'],render);
    $('#export-temp').addEventListener('click',()=>{download([['Fecha/hora','Equipo o ubicación','Lote','Lectura °C','Límite mínimo °C (ingresado)','Límite máximo °C (ingresado)'],...records.map(x=>[x.when,x.place,x.lot,x.temp,x.min??'',x.max??''])],'registro-temperatura-local.csv');});
    $('#clear-temp').addEventListener('click',()=>{if(records.length&&window.confirm('¿Borrar las lecturas locales de este navegador?')){records=[];save();render();}});
    render();
  };

  const nutrition = () => {
    const host=$('#nutrition-rows');let id=0;
    const add=(initial={})=>{
      id+=1;const row=document.createElement('div');row.className='line-item nutrition-line';row.dataset.nutritionRow=String(id);
      const name=inputField({id:`nut-name-${id}`,label:'Ingrediente',type:'text',placeholder:'Ej. fresa congelada',value:initial.name||''});name.input.dataset.role='name';name.input.maxLength=70;
      const grams=inputField({id:`nut-grams-${id}`,label:'Cantidad usada (g)',placeholder:'Peso usado',step:'0.01',value:initial.grams||''});grams.input.dataset.role='grams';
      const nutrients=[['kcal','Energía kcal / 100 g'],['sugars','Azúcares g / 100 g'],['protein','Proteína g / 100 g'],['fiber','Fibra g / 100 g'],['fat','Grasa g / 100 g']];
      const inputs={};
      nutrients.forEach(([key,label])=>{const cell=inputField({id:`nut-${key}-${id}`,label,placeholder:'Dato de etiqueta',step:'0.01',value:initial[key]||''});cell.input.dataset.role=key;inputs[key]=cell;row.append(cell.wrap);});
      const remove=document.createElement('button');remove.type='button';remove.className='remove-row';remove.setAttribute('aria-label','Quitar ingrediente');remove.textContent='×';remove.addEventListener('click',()=>{row.remove();update();});
      row.prepend(name.wrap,grams.wrap);row.append(remove);host.append(row);return row;
    };
    const update=()=>{
      const keys=['kcal','sugars','protein','fiber','fat'];
      const ingredients=[...host.querySelectorAll('[data-nutrition-row]')].map(row=>{
        ['grams',...keys].forEach(key=>{const field=row.querySelector(`[data-role="${key}"]`);field.setAttribute('aria-invalid',String(field.value!==''&&n(field.value)<0));});
        const raw=Object.fromEntries(['grams',...keys].map(key=>[key,row.querySelector(`[data-role="${key}"]`).value]));
        const name=row.querySelector('[data-role="name"]').value.trim();
        const active=Boolean(name)||Object.values(raw).some(value=>value!=='');
        return active?{name,grams:raw.grams,...Object.fromEntries(keys.map(key=>[key,raw[key]]))}:null;
      }).filter(Boolean);
      const estimate=FCRMath.estimateNutrition({servings:$('#nutrition-servings').value,ingredients});
      const rows=estimate.ingredients.map(line=>({name:line.name,grams:line.grams,vals:line.values,sums:line.complete?line.totals:null,complete:line.complete}));
      const totals=estimate.totals;
      const per=estimate.perServing;
      const complete=estimate.valid;
      const servings=estimate.servings??0;
      set('#nutrition-batch-kcal',complete?f(totals.kcal,1):'—');set('#nutrition-portion-kcal',per?f(per.kcal,1):'—');
      set('#nutrition-portion-sugar',per?`${f(per.sugars,2)} g`:'—');set('#nutrition-portion-protein',per?`${f(per.protein,2)} g`:'—');set('#nutrition-portion-fiber',per?`${f(per.fiber,2)} g`:'—');set('#nutrition-portion-fat',per?`${f(per.fat,2)} g`:'—');
      const message=!servings?'Ingresa el número de porciones mayor que cero.':!rows.length?'Añade al menos un ingrediente y sus valores de etiqueta.':!complete?'Completa con números no negativos en gramos y valores por 100 g; los campos vacíos no se suponen cero.':'Estimación matemática con los valores por 100 g que ingresaste; no es análisis de laboratorio ni etiqueta oficial.';
      set('#nutrition-summary',message);
      return{servings,rows,totals,per,complete};
    };
    host.addEventListener('input',update);host.addEventListener('change',update);listen(['#nutrition-servings'],update);
    $('#add-nutrition-row').addEventListener('click',()=>{const row=add();row.querySelector('[data-role="name"]').focus();});
    $('#download-nutrition').addEventListener('click',()=>{const r=update();download([['Ingrediente','g usados','kcal/100g','azúcares/100g','proteína/100g','fibra/100g','grasa/100g','kcal aporte','azúcares aporte','proteína aporte','fibra aporte','grasa aporte'],...r.rows.map(x=>[x.name,x.grams??'',x.vals.kcal??'',x.vals.sugars??'',x.vals.protein??'',x.vals.fiber??'',x.vals.fat??'',x.sums?.kcal??'',x.sums?.sugars??'',x.sums?.protein??'',x.sums?.fiber??'',x.sums?.fat??'']),[],['Porciones',r.servings],['kcal por porción',r.per?.kcal??''],['Azúcares g/porción',r.per?.sugars??''],['Proteína g/porción',r.per?.protein??''],['Fibra g/porción',r.per?.fiber??''],['Grasa g/porción',r.per?.fat??'']],'estimacion-nutricional-receta-fresa.csv');});
    add({name:'Fresa congelada'});update();
  };

  const tools={
    'escalar-receta-fresas':recipeScaler,
    'merma-rendimiento-fresa':measuredYield,
    'comparar-precio-fresa':comparePrices,
    'calcular-fresa-evento':eventPlanner,
    'porcentaje-fresa-receta':fruitPercent,
    'etiquetas-lote-fresa':labelMaker,
    'inventario-fresa-congelada':inventory,
    'plan-preparacion-fresa':prepSchedule,
    'registro-temperatura-fresa':temperatureLog,
    'nutricion-receta-fresa':nutrition
  };
  const start=tools[app.dataset.extraTool];
  if(start) start();
})();
