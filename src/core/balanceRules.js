import { TILE_TYPES, ROOM_TYPES, ROOM_RULES, BUILDER_CONFIG, BALANCE } from '../config/gameConfig.js';

function totalsFrom(counts) {
    let money = 0;
    let materials = 0;
    let effort = 0;

    for (const [type, amount] of Object.entries(counts)) {
        money += TILE_TYPES[type].cost * amount;
        materials += TILE_TYPES[type].materials * amount;
        effort += TILE_TYPES[type].days * amount;
    }

    effort += Math.ceil(materials / BUILDER_CONFIG.bagCapacity) * BALANCE.tripEffort;

    return { money, materials, days: Math.ceil(effort / BUILDER_CONFIG.effortPerDay) };
}

export function estimatePlan(grid) {
    const counts = {};

    grid.flat().forEach(cell => {
        if (cell) counts[cell.type] = (counts[cell.type] || 0) + 1;
    });

    return totalsFrom(counts);
}

export function briefLimits(requirements) {
    const counts = {};
    let rooms = 0;
    let walls = 0;

    for (const type of ROOM_TYPES) {
        const amount = requirements[type] || 0;
        const { ref } = ROOM_RULES[type];

        counts[type] = amount * ref;
        rooms += amount;
        walls += amount * (Math.round(2 * Math.sqrt(ref)) + 5); // paredes divididas entre vizinhos
    }

    counts.window = requirements.window || 0;
    counts.door = rooms;
    counts.wall = Math.max(0, walls - counts.window - counts.door);

    const base = totalsFrom(counts);
    const roundUp = (value, step) => Math.ceil(value / step) * step;

    return {
        budget: Math.max(1000, roundUp(base.money * BALANCE.moneyMargin, 500)),
        materials: Math.max(20, roundUp(base.materials * BALANCE.materialMargin, 10)),
        deadline: Math.max(1, Math.ceil(base.days * BALANCE.deadlineMargin))
    };
}
