import { daysFrom, deadlineExtensionTerms, planCells } from '../core/constructionRules.js';
import { validateRequirements } from '../core/planRules.js';
import { parseConstruction, parseProject } from './projectService.js';

function requireNonNegativeNumber(value, label) {
    const number = Number(value);

    if (!Number.isFinite(number) || number < 0) {
        throw new Error(`${label} inválido no arquivo da obra.`);
    }

    return number;
}

export function prepareClientReview(data) {
    if (!data?.construction || !Array.isArray(data.construction.built)) {
        throw new Error('O arquivo não contém o progresso da construção.');
    }

    if (!data.floorPlan) {
        throw new Error('O arquivo não contém uma planta concluída.');
    }

    const rawConstruction = data.construction;
    requireNonNegativeNumber(rawConstruction.money, 'Saldo');

    if (rawConstruction.effort === undefined && rawConstruction.days === undefined) {
        throw new Error('O arquivo não contém o tempo de construção.');
    }

    if (rawConstruction.effort !== undefined) {
        requireNonNegativeNumber(rawConstruction.effort, 'Esforço');
    } else {
        requireNonNegativeNumber(rawConstruction.days, 'Prazo utilizado');
    }

    const project = parseProject(data);
    const construction = parseConstruction(rawConstruction, project);
    construction.days = daysFrom(construction.effort);

    return {
        project,
        construction,
        results: getClientReviewResults(project, construction),
        previousReview: data.clientReview ?? null
    };
}

export function getClientReviewResults(project, construction) {
    const grid = project.floorPlan.grid;
    const requirements = validateRequirements(grid, project.client.requirements);
    const cells = planCells(grid);
    const built = new Set(construction.built);
    const completed = cells.length > 0 && cells.every(index => built.has(index));

    const budget = Number(project.client.budget);
    const money = Number(construction.money);
    const extensionDays = Number(construction.deadlineExtension) || 0;
    const extensionCost = Number(construction.extensionCost) || 0;
    const extensionUsed = construction.extensionUsed === true;
    const extensionTerms = deadlineExtensionTerms(project);
    const extensionValid = extensionUsed
        ? extensionDays === extensionTerms.days && extensionCost === extensionTerms.cost
        : extensionDays === 0 && extensionCost === 0;
    const chargedExtension = extensionUsed ? extensionCost : 0;
    const withinBudget = Number.isFinite(budget)
        && Number.isFinite(money)
        && money >= 0
        && money <= budget - chargedExtension;

    const deadline = Number(project.client.deadline);
    const effectiveDeadline = deadline + (extensionValid ? extensionDays : 0);
    const days = daysFrom(construction.effort);
    const withinDeadline = extensionValid
        && Number.isFinite(deadline)
        && days <= effectiveDeadline;
    const floorsMatch = project.floorPlan.floors === project.client.floors;
    const requirementsMet = requirements.every(result => result.valid);

    return {
        requirements,
        totalTiles: cells.length,
        completedTiles: cells.filter(index => built.has(index)).length,
        completed,
        withinBudget,
        withinDeadline,
        days,
        effectiveDeadline,
        extensionDays,
        extensionValid,
        acceleratedTiles: construction.acceleratedTiles,
        requirementsMet,
        floorsMatch,
        approved: completed
            && withinBudget
            && withinDeadline
            && requirementsMet
            && floorsMatch
    };
}
