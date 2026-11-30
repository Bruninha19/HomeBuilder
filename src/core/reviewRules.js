import { validateRequirements } from './planRules.js';
import { planCells, daysFrom } from './constructionRules.js';

export function reviewConstruction(project, construction) {
    const grid = project.floorPlan.grid;
    const { budget, deadline, requirements } = project.client;

    const results = validateRequirements(grid, requirements);
    const cells = planCells(grid);
    const built = new Set(construction.built);
    const builtCount = cells.filter(index => built.has(index)).length;
    const days = daysFrom(construction.effort);

    const completed = cells.length > 0 && builtCount === cells.length;
    const withinBudget = construction.money >= 0 && construction.money <= budget;
    const withinDeadline = days <= deadline;

    return {
        results,
        total: cells.length,
        builtCount,
        days,
        completed,
        withinBudget,
        withinDeadline,
        approved: completed && withinBudget && withinDeadline && results.every(r => r.valid)
    };
}
