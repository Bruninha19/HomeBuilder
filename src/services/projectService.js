// Formato do JSON: criação, validação e exportação
import { GAME_CONFIG, REQUIREMENTS, BUILDER_CONFIG } from '../config/gameConfig.js';
import { sanitizeGrid } from '../core/planRules.js';
import { createConstruction, daysFrom, planCells } from '../core/constructionRules.js';
import { downloadJSON } from './persistence.js';

const toNumber = value => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, number) : 0;
};

function parseBudget(value) {
    if (typeof value !== 'string') return toNumber(value);

    const normalized = value.trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
    const brazilianAmount = normalized.includes(',')
        ? normalized.replace(/\./g, '').replace(',', '.')
        : /^\d{1,3}(?:\.\d{3})+$/.test(normalized)
            ? normalized.replace(/\./g, '')
            : normalized;

    return toNumber(brazilianAmount);
}

function parseFloorCount(value) {
    const floors = Number(value);

    if (!Number.isInteger(floors) || floors < 1 || floors > GAME_CONFIG.maxFloors) {
        throw new Error(`A quantidade de andares deve estar entre 1 e ${GAME_CONFIG.maxFloors}.`);
    }

    return floors;
}

function parseRequirements(source = {}) {
    return Object.fromEntries(
        Object.keys(REQUIREMENTS).map(key => [
            key,
            Math.min(toNumber(source[key]), ['kitchen', 'garage'].includes(key) ? 1 : Infinity)
        ])
    );
}

export function createProject({
    name,
    budget,
    deadline,
    style,
    notes,
    requirements,
    floors = 1
}) {
    return {
        version: 2,
        game: 'House Builder',
        project: {
            id: `HB-${Date.now()}`,
            name: name.trim() || 'Nova Casa',
            status: 'requirements',
            createdAt: new Date().toISOString()
        },
        client: {
            budget: parseBudget(budget),
            deadline: toNumber(deadline),
            style,
            notes,
            floors: parseFloorCount(floors),
            requirements: parseRequirements(requirements)
        },
        floorPlan: null,
        construction: null
    };
}

export function parseProject(data) {
    if (data?.game !== 'House Builder' || !data.project || !data.client) {
        throw new Error('Arquivo JSON inválido.');
    }

    const plan = data.floorPlan;
    const floors = parseFloorCount(data.client.floors ?? plan?.floors ?? 1);

    if (plan && (
        plan.width !== GAME_CONFIG.width ||
        plan.height !== GAME_CONFIG.height ||
        !Array.isArray(plan.grid)
    )) {
        throw new Error('Dimensões da planta incompatíveis.');
    }

    const planFloors = plan ? parseFloorCount(plan.floors ?? floors) : null;

    return {
        ...data,
        project: { ...data.project, name: String(data.project.name || 'Nova Casa') },
        client: {
            ...data.client,
            budget: parseBudget(data.client.budget),
            deadline: toNumber(data.client.deadline),
            style: String(data.client.style || ''),
            notes: String(data.client.notes || ''),
            floors,
            requirements: parseRequirements(data.client.requirements)
        },
        floorPlan: plan
            ? { ...plan, floors: planFloors, grid: sanitizeGrid(plan.grid) }
            : null,
        construction: null // o andamento fica em state.construction
    };
}

export function parseConstruction(saved, project) {
    const fresh = createConstruction(project.client.budget);

    if (!saved) return fresh;

    const valid = new Set(planCells(project.floorPlan.grid));
    const savedEffort = saved.effort === undefined
        ? toNumber(saved.days) * 10
        : toNumber(saved.effort);
    const helpers = Math.min(
        BUILDER_CONFIG.maxHelpers,
        Math.floor(toNumber(saved.helpers))
    );
    const helperBags = Array.from({ length: helpers }, (_, index) =>
        Math.min(
            BUILDER_CONFIG.bagCapacity,
            Math.floor(toNumber(saved.helperBags?.[index]))
        )
    );

    return {
        money: toNumber(saved.money ?? fresh.money),
        stock: toNumber(saved.stock ?? saved.materials ?? fresh.stock),
        bag: toNumber(saved.bag),
        effort: savedEffort,
        built: [...new Set(Array.isArray(saved.built) ? saved.built : [])]
            .filter(index => Number.isInteger(index) && valid.has(index)),
        completedAt: saved.completedAt ?? null,
        deadlineExtension: toNumber(saved.deadlineExtension),
        extensionUsed: saved.extensionUsed === true,
        extensionCost: toNumber(saved.extensionCost),
        helpers,
        helperBags,
        fastMode: saved.fastMode === true,
        acceleratedTiles: toNumber(saved.acceleratedTiles)
    };
}

export function exportProject(project, stage, construction = null) {
    const data = {
        ...project,
        construction: construction && {
            ...construction,
            days: daysFrom(construction.effort)
        }
    };

    const name = project.project.name
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9_-]+/gi, '_');

    downloadJSON(data, `${name}-${stage}.json`);
}
