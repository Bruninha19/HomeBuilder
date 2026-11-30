import { GAME_CONFIG, REQUIREMENTS } from '../config/gameConfig.js';
import { sanitizeGrid } from '../core/planRules.js';
import { createConstruction, daysFrom, planCells } from '../core/constructionRules.js';
import { briefLimits } from '../core/balanceRules.js';
import { downloadJSON } from './persistence.js';

const toNumber = value => Math.max(0, Number(value) || 0);

function parseRequirements(source = {}) {
    return Object.fromEntries(
        Object.keys(REQUIREMENTS).map(key => [key, toNumber(source[key])])
    );
}

export function createProject({ name, budget, deadline, materials, style, notes, requirements }) {
    const parsed = parseRequirements(requirements);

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
            budget: toNumber(budget),
            deadline: toNumber(deadline),
            materials: toNumber(materials) || briefLimits(parsed).materials,
            style,
            notes,
            requirements: parsed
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

    if (plan && (
        plan.width !== GAME_CONFIG.width ||
        plan.height !== GAME_CONFIG.height ||
        !Array.isArray(plan.grid)
    )) {
        throw new Error('Dimensões da planta incompatíveis.');
    }

    const requirements = parseRequirements(data.client.requirements);

    return {
        ...data,
        project: { ...data.project, name: String(data.project.name || 'Nova Casa') },
        client: {
            ...data.client,
            budget: toNumber(data.client.budget),
            deadline: toNumber(data.client.deadline),
            materials: toNumber(data.client.materials) || briefLimits(requirements).materials,
            style: String(data.client.style || ''),
            notes: String(data.client.notes || ''),
            requirements
        },
        floorPlan: plan ? { ...plan, grid: sanitizeGrid(plan.grid) } : null,
        construction: null // o andamento fica em state.construction
    };
}

export function parseConstruction(saved, project) {
    const fresh = createConstruction(project.client);

    if (!saved) return fresh;

    const valid = new Set(planCells(project.floorPlan.grid));

    return {
        money: toNumber(saved.money ?? fresh.money),
        stock: toNumber(saved.stock ?? saved.materials ?? fresh.stock),
        bag: toNumber(saved.bag),
        effort: toNumber(saved.effort ?? saved.days),
        built: [...new Set(saved.built)].filter(index => valid.has(index)),
        completedAt: saved.completedAt ?? null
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