// Inventory and crafting: what the player carries, what each recipe costs,
// and whether a recipe can be afforded right now.
import { RECIPES } from './config.js';

export function createInventory() {
  return { wood: 0, stone: 0, berry: 0, herb: 0, meal: 0, torch: 0 };
}

/** True when `inv` can pay `recipe`'s cost. */
export function canAfford(inv, recipeName) {
  const recipe = RECIPES[recipeName];
  if (!recipe) return false;
  return Object.keys(recipe).every((key) => {
    if (key === 'label' || key === 'key' || key === 'hint') return true;
    return (inv[key] ?? 0) >= recipe[key];
  });
}

/** Spend the recipe's cost from `inv`. Returns false when unaffordable. */
export function payFor(inv, recipeName) {
  if (!canAfford(inv, recipeName)) return false;
  const recipe = RECIPES[recipeName];
  for (const key of Object.keys(recipe)) {
    if (key === 'label' || key === 'key' || key === 'hint') continue;
    inv[key] -= recipe[key];
  }
  return true;
}

/** Human-readable cost line, e.g. "8 wood · 4 stone". */
export function recipeCostText(recipeName) {
  const recipe = RECIPES[recipeName];
  const parts = [];
  for (const key of Object.keys(recipe)) {
    if (key === 'label' || key === 'key' || key === 'hint') continue;
    parts.push(`${recipe[key]} ${key}`);
  }
  return parts.join(' · ');
}

/** How many of each resource the player is carrying, for the HUD. */
export function inventoryLines(inv) {
  return [
    { key: 'wood', label: 'Wood', count: inv.wood, color: '#b07a3e' },
    { key: 'stone', label: 'Stone', count: inv.stone, color: '#9aa3ad' },
    { key: 'berry', label: 'Berries', count: inv.berry, color: '#d94f6a' },
    { key: 'herb', label: 'Herbs', count: inv.herb, color: '#7ec850' },
    { key: 'meal', label: 'Meals', count: inv.meal, color: '#e8a94e' },
    { key: 'torch', label: 'Torches', count: inv.torch, color: '#f2c14e' },
  ];
}
