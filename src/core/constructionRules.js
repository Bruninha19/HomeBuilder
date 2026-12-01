import { GAME_CONFIG, TILE_TYPES, BUILDER_CONFIG } from '../config/gameConfig.js';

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

export function createConstruction(budget) {
    return {
        money: budget,
        stock: Math.max(20, Math.floor(budget / BUILDER_CONFIG.budgetPerMaterial)),
        bag: 0,
        effort: 0,
        built: [],
        completedAt: null,
        deadlineExtension: 0,
        extensionUsed: false,
        extensionCost: 0,
        helpers: 0,
        helperBags: [],
        fastMode: false,
        acceleratedTiles: 0
    };
}

export function helperHireTerms(project) {
    const budget = Number(project?.client?.budget) || 0;

    return {
        cost: Math.max(1, Math.ceil(budget * BUILDER_CONFIG.helperCostRate))
    };
}

export function hireHelper(construction, project) {
    if (construction.helpers >= BUILDER_CONFIG.maxHelpers) {
        return { ok: false, reason: 'A equipe já atingiu o limite de ajudantes.' };
    }

    const terms = helperHireTerms(project);

    if (construction.money < terms.cost) {
        return {
            ok: false,
            reason: `Dinheiro insuficiente. Contratar um ajudante custa $${terms.cost}.`
        };
    }

    construction.money -= terms.cost;
    construction.helpers++;
    construction.helperBags.push(0);

    return { ok: true, terms };
}

export function workforceSize(construction) {
    return 1 + Math.min(
        BUILDER_CONFIG.maxHelpers,
        Math.max(0, Math.floor(Number(construction.helpers) || 0))
    );
}

export function acceleratedCost(type) {
    return Math.ceil(type.cost * 0.5);
}

export function buildCost(type, accelerated = false) {
    return type.cost + (accelerated ? acceleratedCost(type) : 0);
}

export function deadlineExtensionTerms(project) {
    const deadline = Number(project?.client?.deadline) || 0;
    const budget = Number(project?.client?.budget) || 0;

    return {
        days: Math.max(1, Math.ceil(deadline * 0.25)),
        cost: Math.max(1, Math.ceil(budget * 0.05))
    };
}

export function requestDeadlineExtension(construction, project) {
    if (construction.extensionUsed) {
        return { ok: false, reason: 'A extensão de prazo já foi solicitada.' };
    }

    const terms = deadlineExtensionTerms(project);

    if (construction.money < terms.cost) {
        return {
            ok: false,
            reason: `Dinheiro insuficiente. A extensão custa $${terms.cost}.`
        };
    }

    construction.money -= terms.cost;
    construction.deadlineExtension = terms.days;
    construction.extensionCost = terms.cost;
    construction.extensionUsed = true;

    return { ok: true, terms };
}

export function requiredResources(grid, built, accelerated = false) {
    return pendingCells(grid, built).reduce((total, index) => {
        const type = typeAt(grid, index);

        return {
            money: total.money + buildCost(type, accelerated),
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

export function checkBuild({
    grid,
    construction,
    built,
    player,
    depot,
    target,
    accelerated = false
}) {
    const type = typeAt(grid, target);
    const fail = reason => ({ ok: false, reason });

    if (!type) return fail('Não há nada na planta aqui.');
    if (built.has(target)) return fail('Esse elemento já foi construído.');
    if (type.solid && player === target) return fail('Saia de cima do tile antes de construir.');
    if (construction.money < buildCost(type, accelerated)) {
        return fail('Dinheiro insuficiente para construir esse elemento.');
    }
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

export function applyBuild(grid, construction, target, accelerated = construction.fastMode) {
    const type = typeAt(grid, target);

    construction.money -= buildCost(type, accelerated);
    construction.bag -= type.materials;
    construction.effort += type.days * (accelerated ? 0.5 : 1) / workforceSize(construction);
    if (accelerated) construction.acceleratedTiles++;
    construction.built.push(target);
}

export function applyHelperBuild(
    grid,
    construction,
    built,
    player,
    depot,
    helperIndex,
    target,
    accelerated = construction.fastMode
) {
    const type = typeAt(grid, target);
    const fail = reason => ({ ok: false, reason });

    if (!type) return fail('Não há nada na planta aqui.');
    if (built.has(target)) return fail('Esse elemento já foi construído.');
    if (construction.money < buildCost(type, accelerated)) {
        return fail('Dinheiro insuficiente para construir esse elemento.');
    }
    if ((construction.helperBags[helperIndex] ?? 0) < type.materials) {
        return fail('Mochila do ajudante sem materiais. Ele precisa voltar ao depósito.');
    }

    const helperConstruction = {
        ...construction,
        bag: construction.helperBags[helperIndex]
    };
    const check = checkBuild({
        grid,
        construction: helperConstruction,
        built,
        player,
        depot,
        target,
        accelerated
    });

    if (!check.ok) return check;

    applyBuild(grid, helperConstruction, target, accelerated);

    construction.helperBags[helperIndex] = helperConstruction.bag;
    construction.money = helperConstruction.money;
    construction.effort = helperConstruction.effort;
    construction.acceleratedTiles = helperConstruction.acceleratedTiles;
    built.add(target);

    return { ok: true, type };
}

export function refillHelperBag(construction, helperIndex, reservedStock = 0) {
    const current = construction.helperBags[helperIndex] ?? 0;
    const availableStock = Math.max(0, construction.stock - reservedStock);
    const amount = Math.min(
        BUILDER_CONFIG.bagCapacity - current,
        availableStock
    );

    construction.helperBags[helperIndex] = current + amount;
    construction.stock -= amount;

    return amount;
}

// Passa materiais do estoque para a mochila
export function refillBag(construction, reservedStock = 0) {
    const amount = Math.min(
        BUILDER_CONFIG.bagCapacity - construction.bag,
        Math.max(0, construction.stock - reservedStock)
    );

    construction.bag += amount;
    construction.stock -= amount;

    return amount;
}