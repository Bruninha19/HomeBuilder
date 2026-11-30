import { GAME_CONFIG, TILE_TYPES, BUILDER_CONFIG, BALANCE } from '../config/gameConfig.js';

const { width, height } = GAME_CONFIG;

export const toIndex = (x, y) => y * width + x;
export const toXY = index => ({ x: index % width, y: Math.floor(index / width) });
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < width && y < height;

export function neighbors(index) {
    const { x, y } = toXY(index);

    return [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]
        .filter(([nx, ny]) => inBounds(nx, ny))
        .map(([nx, ny]) => toIndex(nx, ny));
}

export function typeAt(grid, index) {
    const { x, y } = toXY(index);
    const cell = grid[y][x];

    return cell ? TILE_TYPES[cell.type] : null;
}

export function planCells(grid) {
    return grid.flat().flatMap((cell, index) => (cell ? [index] : []));
}

export function pendingCells(grid, built) {
    return planCells(grid).filter(index => !built.has(index));
}

export function isBlocked(grid, built, index) {
    return built.has(index) && Boolean(typeAt(grid, index)?.solid);
}

export const daysFrom = effort => Math.ceil(effort / BUILDER_CONFIG.effortPerDay);

export function createConstruction({ budget, materials }) {
    return {
        money: budget,
        stock: materials,
        bag: 0,
        effort: 0,
        built: [],
        completedAt: null
    };
}

export function requiredResources(grid, built) {
    return pendingCells(grid, built).reduce((total, index) => {
        const type = typeAt(grid, index);

        return {
            money: total.money + type.cost,
            materials: total.materials + type.materials
        };
    }, { money: 0, materials: 0 });
}

// Busca em largura pro boneco andar sozinho desviando
export function explore(start, blocked) {
    const previous = new Map([[start, null]]);
    const order = [start];

    for (let i = 0; i < order.length; i++) {
        for (const next of neighbors(order[i])) {
            if (previous.has(next) || blocked(next)) continue;

            previous.set(next, order[i]);
            order.push(next);
        }
    }

    return { order, previous };
}
export function findPath(start, isGoal, blocked) {
    const { order, previous } = explore(start, blocked);
    const goal = order.find(isGoal);

    if (goal === undefined) return null;

    const path = [];

    for (let step = goal; step !== start; step = previous.get(step)) {
        path.unshift(step);
    }

    return path;
}

// define o deposito de materiais priorizando o canto inferior direito
export function findDepot(grid) {
    const solid = index => Boolean(typeAt(grid, index)?.solid);
    const seen = new Set();
    let largest = [];

    for (let index = 0; index < width * height; index++) {
        if (seen.has(index) || solid(index)) continue;

        const area = explore(index, solid).order;
        area.forEach(cell => seen.add(cell));

        if (area.length > largest.length) largest = area;
    }

    const score = index => {
        const { x, y } = toXY(index);

        return (typeAt(grid, index) ? 1000 : 0) + x + (height - 1 - y);
    };

    return [...largest].sort((a, b) => score(a) - score(b))[0] ?? 0;
}

export const priceOf = (type, fee = 0) => Math.ceil(type.cost * (1 + fee));

export function checkBuild({ grid, construction, built, player, depot, target, fee = 0 }) {
    const type = typeAt(grid, target);
    const fail = reason => ({ ok: false, reason });

    if (!type) return fail('Não há nada na planta aqui.');
    if (built.has(target)) return fail('Esse elemento já foi construído.');
    if (type.solid && player === target) return fail('Saia de cima do tile antes de construir.');
    if (construction.money < priceOf(type, fee)) return fail('Dinheiro insuficiente!');
    if (construction.bag < type.materials) return fail('Mochila sem materiais. Vá até o depósito.');

    if (type.solid) {
        const after = new Set(built).add(target);
        const reach = new Set(explore(player, i => isBlocked(grid, after, i)).order);
        const cut = !reach.has(depot) || pendingCells(grid, after).some(i => !reach.has(i));

        if (cut) {
            return fail('Isso fecharia o caminho. Construa o que está do outro lado primeiro.');
        }
    }

    return { ok: true };
}

export function applyBuild(grid, construction, target, fee = 0) {
    const type = typeAt(grid, target);

    construction.money -= priceOf(type, fee);
    construction.bag -= type.materials;
    construction.effort += type.days;
    construction.built.push(target);
}

// Passa materiais do estoque para a mochila
export function refillBag(construction) {
    const amount = Math.min(
        BUILDER_CONFIG.bagCapacity - construction.bag,
        construction.stock
    );

    construction.bag += amount;
    construction.stock -= amount;

    // ida ao depósito consome tempo
    if (amount) construction.effort += BALANCE.tripEffort;

    return amount;
}