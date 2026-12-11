(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.FCRMath = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const nonnegative = value => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
  const finiteOrNull = value => {
    if (value === null || value === undefined || String(value).trim() === '') return null;
    const number = Number(String(value).trim().replace(',', '.'));
    return Number.isFinite(number) ? number : null;
  };

  function calculateDemand({ rows = [], stockKg = 0, packSizeKg = 5, bufferPercent = 0 } = {}) {
    const grossGrams = rows.reduce((sum, row) => sum + nonnegative(row.grams) * nonnegative(row.servings), 0);
    const grossKg = grossGrams / 1000;
    const stock = nonnegative(stockKg);
    const packSize = Number(packSizeKg);
    const valid = Number.isFinite(packSize) && packSize > 0;
    const buffer = Math.min(300, nonnegative(bufferPercent));
    if (!valid) return { grossGrams, grossKg, bufferedKg: grossKg, netKg: 0, packs: 0, leftoverKg: 0, packSizeKg: 0, stockKg: stock, bufferPercent: buffer, valid: false };
    const bufferedKg = grossKg * (1 + buffer / 100);
    const netKg = Math.max(0, bufferedKg - stock);
    const packs = netKg > 0 ? Math.ceil((netKg / packSize) - 1e-10) : 0;
    const leftoverKg = packs > 0 ? Math.max(0, packs * packSize - netKg) : 0;
    return { grossGrams, grossKg, bufferedKg, netKg, packs, leftoverKg, packSizeKg: packSize, stockKg: stock, bufferPercent: buffer, valid: true };
  }

  function calculateCost({ lines = [], otherCosts = 0, servings = 1, salePrice = 0 } = {}) {
    const details = lines.map(line => {
      const price = nonnegative(line.price);
      const content = nonnegative(line.content);
      const used = nonnegative(line.used);
      const cost = content > 0 ? (price / content) * used : 0;
      return { ...line, price, content, used, cost };
    });
    const ingredients = details.reduce((sum, line) => sum + line.cost, 0);
    const other = nonnegative(otherCosts);
    const batchTotal = ingredients + other;
    const portionCount = nonnegative(servings);
    const perServing = portionCount > 0 ? batchTotal / portionCount : 0;
    const sale = nonnegative(salePrice);
    return {
      lines: details,
      ingredients,
      otherCosts: other,
      batchTotal,
      servings: portionCount,
      perServing,
      salePrice: sale,
      difference: sale > 0 ? sale - perServing : null,
      costToSalePercent: sale > 0 ? (perServing / sale) * 100 : null
    };
  }

  function scaleRecipe({ originalServings, targetServings, ingredients = [] } = {}) {
    const original = finiteOrNull(originalServings);
    const target = finiteOrNull(targetServings);
    const valid = original !== null && original > 0 && target !== null && target > 0;
    const factor = valid ? target / original : 0;
    const lines = ingredients.map(line => {
      const quantity = finiteOrNull(line.quantity);
      const normalized = quantity === null ? 0 : Math.max(0, quantity);
      return { ...line, quantity: normalized, adjustedQuantity: valid ? normalized * factor : 0 };
    });
    return { valid, originalServings: original, targetServings: target, factor, ingredients: lines };
  }

  function calculateMeasuredYield({ inputGrams, usableGrams, purchaseCost } = {}) {
    const input = finiteOrNull(inputGrams);
    const usable = finiteOrNull(usableGrams);
    const cost = finiteOrNull(purchaseCost);
    const valid = input !== null && input > 0 && usable !== null && usable >= 0 && usable <= input;
    const lossGrams = valid ? input - usable : 0;
    const yieldPercent = valid ? (usable / input) * 100 : 0;
    return {
      valid,
      inputGrams: input,
      usableGrams: usable,
      purchaseCost: cost,
      lossGrams,
      lossPercent: valid ? (lossGrams / input) * 100 : 0,
      yieldPercent,
      costPerUsableKg: valid && usable > 0 && cost !== null && cost >= 0 ? cost / (usable / 1000) : null
    };
  }

  function compareCostPerUsableKg({ price, netGrams, yieldPercent } = {}) {
    const amount = finiteOrNull(price);
    const weight = finiteOrNull(netGrams);
    const yieldPct = finiteOrNull(yieldPercent);
    const valid = amount !== null && amount >= 0 && weight !== null && weight > 0 && yieldPct !== null && yieldPct > 0 && yieldPct <= 100;
    const usableGrams = valid ? weight * yieldPct / 100 : 0;
    return {
      valid,
      price: amount,
      netGrams: weight,
      yieldPercent: yieldPct,
      usableGrams,
      pricePerUsableKg: valid ? amount / (usableGrams / 1000) : null
    };
  }

  function calculateEventDemand({ guests, servingsPerGuest, gramsPerServing, stockKg = 0, packSizeKg = 5 } = {}) {
    const guestCount = finiteOrNull(guests);
    const portions = finiteOrNull(servingsPerGuest);
    const grams = finiteOrNull(gramsPerServing);
    const stock = finiteOrNull(stockKg);
    const pack = finiteOrNull(packSizeKg);
    const validInputs = guestCount !== null && guestCount > 0 && portions !== null && portions > 0 && grams !== null && grams > 0 && (stock === null || stock >= 0) && pack !== null && pack > 0;
    const totalServings = validInputs ? guestCount * portions : 0;
    const demand = calculateDemand({
      rows: [{ grams: grams ?? 0, servings: totalServings }],
      stockKg: stock ?? 0,
      packSizeKg: pack ?? 0,
      bufferPercent: 0
    });
    return {
      ...demand,
      valid: validInputs && demand.valid,
      guests: guestCount,
      servingsPerGuest: portions,
      gramsPerServing: grams,
      totalServings,
      stockKg: stock ?? 0
    };
  }

  function calculateMassPercentage({ strawberryGrams, otherGrams } = {}) {
    const strawberry = finiteOrNull(strawberryGrams);
    const other = finiteOrNull(otherGrams);
    const totalGrams = strawberry !== null && other !== null && strawberry >= 0 && other >= 0 ? strawberry + other : 0;
    const valid = totalGrams > 0;
    return {
      valid,
      strawberryGrams: strawberry,
      otherGrams: other,
      totalGrams,
      percent: valid ? strawberry / totalGrams * 100 : 0
    };
  }

  const NUTRIENT_KEYS = ['kcal', 'sugars', 'protein', 'fiber', 'fat'];
  function estimateNutrition({ ingredients = [], servings } = {}) {
    const portionCount = finiteOrNull(servings);
    const lines = ingredients.map(ingredient => {
      const grams = finiteOrNull(ingredient.grams);
      const values = Object.fromEntries(NUTRIENT_KEYS.map(key => [key, finiteOrNull(ingredient[key])]));
      const complete = grams !== null && grams >= 0 && NUTRIENT_KEYS.every(key => values[key] !== null && values[key] >= 0);
      const totals = Object.fromEntries(NUTRIENT_KEYS.map(key => [key, complete ? values[key] * grams / 100 : 0]));
      return { name: String(ingredient.name || ''), grams, values, complete, totals };
    });
    const totals = Object.fromEntries(NUTRIENT_KEYS.map(key => [key, lines.reduce((sum, line) => sum + line.totals[key], 0)]));
    const valid = portionCount !== null && portionCount > 0 && lines.length > 0 && lines.every(line => line.complete);
    const perServing = valid ? Object.fromEntries(NUTRIENT_KEYS.map(key => [key, totals[key] / portionCount])) : null;
    return { valid, servings: portionCount, ingredients: lines, totals, perServing };
  }

  function calculatePrepSchedule({ serviceAt, leadHours } = {}) {
    const lead = finiteOrNull(leadHours);
    const hasServiceTime = serviceAt instanceof Date || (serviceAt !== null && serviceAt !== undefined && String(serviceAt).trim() !== '');
    const serviceTime = hasServiceTime ? (serviceAt instanceof Date ? serviceAt.getTime() : new Date(serviceAt).getTime()) : NaN;
    const valid = Number.isFinite(serviceTime) && lead !== null && lead >= 0;
    return {
      valid,
      serviceAt: Number.isFinite(serviceTime) ? new Date(serviceTime) : null,
      leadHours: lead,
      startAt: valid ? new Date(serviceTime - lead * 3600000) : null
    };
  }

  function checkTemperatureRange({ reading, minimum, maximum } = {}) {
    const value = finiteOrNull(reading);
    const min = finiteOrNull(minimum);
    const max = finiteOrNull(maximum);
    const valid = value !== null && min !== null && max !== null && min <= max;
    return { valid, reading: value, minimum: min, maximum: max, within: valid && value >= min && value <= max };
  }

  function b2bVolumeStatus(packs, pattern, frequency) {
    const quantity = Number(packs);
    const valid = Number.isInteger(quantity) && quantity >= 0;
    if (!valid) return 'invalid-quantity';
    if (pattern === 'first') return quantity >= 3 ? 'first-qualified' : 'first-below';
    if (pattern === 'recurring') {
      if (frequency !== 'weekly') return 'frequency-not-weekly';
      return quantity >= 1 ? 'weekly-qualified' : 'weekly-below';
    }
    return 'other-repeat';
  }

  function packsForKilograms(netKg, packSizeKg = 5) {
    const net = nonnegative(netKg);
    const size = Number(packSizeKg);
    if (!Number.isFinite(size) || size <= 0 || net <= 0) return 0;
    return Math.ceil((net / size) - 1e-10);
  }

  return {
    calculateDemand,
    calculateCost,
    scaleRecipe,
    calculateMeasuredYield,
    compareCostPerUsableKg,
    calculateEventDemand,
    calculateMassPercentage,
    estimateNutrition,
    calculatePrepSchedule,
    checkTemperatureRange,
    b2bVolumeStatus,
    packsForKilograms
  };
});
