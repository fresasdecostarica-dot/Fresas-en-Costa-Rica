#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const MathTool = require('../assets/js/math.js');
const approx = (actual, expected, epsilon = 1e-9) => assert.ok(Math.abs(actual - expected) < epsilon, `${actual} should be close to ${expected}`);

// Existing suite: demand, cost, B2B criteria and pack rounding.
const demand = MathTool.calculateDemand({
  rows: [{ grams: 20, servings: 100 }, { grams: 15, servings: 50 }],
  stockKg: 0.5,
  packSizeKg: 5,
  bufferPercent: 10
});
assert.equal(demand.grossGrams, 2750);
assert.equal(demand.grossKg, 2.75);
approx(demand.bufferedKg, 3.025);
approx(demand.netKg, 2.525);
assert.equal(demand.packs, 1);
approx(demand.leftoverKg, 2.475);
assert.equal(demand.valid, true);

const covered = MathTool.calculateDemand({ rows: [{ grams: 100, servings: 10 }], stockKg: 2, packSizeKg: 5 });
assert.equal(covered.netKg, 0);
assert.equal(covered.packs, 0);
assert.equal(covered.leftoverKg, 0);
assert.equal(MathTool.calculateDemand({ packSizeKg: 0 }).valid, false);
assert.equal(MathTool.calculateDemand({ bufferPercent: 500 }).bufferPercent, 300);

const cost = MathTool.calculateCost({
  lines: [
    { name: 'Fresa', price: 13000, content: 5000, used: 200, unit: 'g' },
    { name: 'Otro insumo', price: 240, content: 1000, used: 50, unit: 'g' }
  ],
  otherCosts: 500,
  servings: 20,
  salePrice: 100
});
assert.equal(cost.lines[0].cost, 520);
assert.equal(cost.lines[1].cost, 12);
assert.equal(cost.ingredients, 532);
assert.equal(cost.batchTotal, 1032);
assert.equal(cost.perServing, 51.6);
assert.equal(cost.difference, 48.4);
assert.equal(cost.costToSalePercent, 51.6);

assert.equal(MathTool.b2bVolumeStatus(3, 'first', 'weekly'), 'first-qualified');
assert.equal(MathTool.b2bVolumeStatus(2, 'first', 'weekly'), 'first-below');
assert.equal(MathTool.b2bVolumeStatus(1, 'recurring', 'weekly'), 'weekly-qualified');
assert.equal(MathTool.b2bVolumeStatus(1, 'recurring', 'fortnightly'), 'frequency-not-weekly');
assert.equal(MathTool.b2bVolumeStatus(0.5, 'first', 'weekly'), 'invalid-quantity');
assert.equal(MathTool.packsForKilograms(15.01, 5), 4);
assert.equal(MathTool.packsForKilograms(0, 5), 0);

// Extra tool: recipe scaling, preserving each entered unit.
const scaled = MathTool.scaleRecipe({
  originalServings: '4', targetServings: '10',
  ingredients: [{ name: 'Fresa', quantity: '300', unit: 'g' }, { name: 'Leche', quantity: '0.5', unit: 'L' }]
});
assert.equal(scaled.valid, true);
assert.equal(scaled.factor, 2.5);
assert.equal(scaled.ingredients[0].adjustedQuantity, 750);
assert.equal(scaled.ingredients[1].adjustedQuantity, 1.25);
assert.equal(MathTool.scaleRecipe({ originalServings: 0, targetServings: 10 }).valid, false);

// Extra tool: measured yield and cost per kilogram actually used.
const measured = MathTool.calculateMeasuredYield({ inputGrams: 1000, usableGrams: 940, purchaseCost: 13000 });
assert.equal(measured.valid, true);
assert.equal(measured.lossGrams, 60);
assert.equal(measured.yieldPercent, 94);
assert.equal(measured.lossPercent, 6);
approx(measured.costPerUsableKg, 13000 / 0.94);
const zeroYield = MathTool.calculateMeasuredYield({ inputGrams: 1000, usableGrams: 0, purchaseCost: 13000 });
assert.equal(zeroYield.valid, true);
assert.equal(zeroYield.yieldPercent, 0);
assert.equal(zeroYield.costPerUsableKg, null);
assert.equal(MathTool.calculateMeasuredYield({ inputGrams: 100, usableGrams: 101 }).valid, false);

// Extra tool: comparison uses the same user-measured basis for each option.
const comparison = MathTool.compareCostPerUsableKg({ price: 13000, netGrams: 5000, yieldPercent: 94 });
assert.equal(comparison.valid, true);
assert.equal(comparison.usableGrams, 4700);
approx(comparison.pricePerUsableKg, 13000 / 4.7);
assert.equal(MathTool.compareCostPerUsableKg({ price: 100, netGrams: 500, yieldPercent: 101 }).valid, false);
assert.equal(MathTool.compareCostPerUsableKg({ price: 100, netGrams: '', yieldPercent: 90 }).valid, false);

// Extra tool: event demand requires an explicit portion and subtracts entered stock.
const event = MathTool.calculateEventDemand({ guests: 20, servingsPerGuest: 1, gramsPerServing: 50, stockKg: 0.25, packSizeKg: 0.5 });
assert.equal(event.valid, true);
assert.equal(event.totalServings, 20);
assert.equal(event.grossKg, 1);
assert.equal(event.netKg, 0.75);
assert.equal(event.packs, 2);
assert.equal(MathTool.calculateEventDemand({ guests: '', servingsPerGuest: 1, gramsPerServing: 50 }).valid, false);

// Extra tool: recipe proportion by mass; blank fields are not assumed to be zero.
const percentage = MathTool.calculateMassPercentage({ strawberryGrams: 250, otherGrams: 750 });
assert.equal(percentage.valid, true);
assert.equal(percentage.totalGrams, 1000);
assert.equal(percentage.percent, 25);
assert.equal(MathTool.calculateMassPercentage({ strawberryGrams: 250, otherGrams: '' }).valid, false);
assert.equal(MathTool.calculateMassPercentage({ strawberryGrams: 250, otherGrams: 0 }).percent, 100);

// Extra tool: only explicitly supplied label values contribute to this estimate.
const nutrition = MathTool.estimateNutrition({
  servings: 2,
  ingredients: [
    { name: 'Fresa', grams: 100, kcal: 32, sugars: 4.9, protein: 0.7, fiber: 2, fat: 0.3 },
    { name: 'Yogur', grams: 100, kcal: 59, sugars: 3.2, protein: 10, fiber: 0, fat: 0.4 }
  ]
});
assert.equal(nutrition.valid, true);
assert.equal(nutrition.totals.kcal, 91);
assert.equal(nutrition.perServing.kcal, 45.5);
approx(nutrition.perServing.sugars, 4.05);
approx(nutrition.perServing.protein, 5.35);
assert.equal(MathTool.estimateNutrition({ servings: 2, ingredients: [{ grams: 100, kcal: 32 }] }).valid, false);

// Extra tools: plan a start time from an entered procedure and compare only user-defined limits.
const schedule = MathTool.calculatePrepSchedule({ serviceAt: '2026-12-05T12:00:00Z', leadHours: 1.5 });
assert.equal(schedule.valid, true);
assert.equal(schedule.startAt.toISOString(), '2026-12-05T10:30:00.000Z');
assert.equal(MathTool.calculatePrepSchedule({ serviceAt: '', leadHours: 1 }).valid, false);
const inside = MathTool.checkTemperatureRange({ reading: -18, minimum: -20, maximum: -16 });
assert.equal(inside.valid, true);
assert.equal(inside.within, true);
assert.equal(MathTool.checkTemperatureRange({ reading: -15, minimum: -20, maximum: -16 }).within, false);
assert.equal(MathTool.checkTemperatureRange({ reading: -18, minimum: -10, maximum: -20 }).valid, false);

console.log('PASS · core calculations and all 10 additional-tool calculation cases');
