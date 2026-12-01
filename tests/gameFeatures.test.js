import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEmptyGrid, buildFloorPlan, validateRequirements } from '../src/core/planRules.js';
import {
    applyBuild,
    buildCost,
    checkBuild,
    createConstruction,
    deadlineExtensionTerms,
    requestDeadlineExtension
} from '../src/core/constructionRules.js';
import { prepareClientReview } from '../src/services/clientReviewService.js';
import { createProject, parseProject } from '../src/services/projectService.js';
import { loadLocal } from '../src/services/persistence.js';

test('briefing keeps area, floors and Brazilian-formatted budgets', () => {
    const project = createProject({
        name: 'Casa de teste',
        budget: 'R$ 39.000',
        deadline: 30,
        style: 'modern',
        notes: '',
        floors: 2,
        requirements: { area: 180 }
    });

    assert.equal(project.client.budget, 39000);
    assert.equal(project.client.floors, 2);
    assert.equal(project.client.requirements.area, 180);
    assert.equal(parseProject(project).client.floors, 2);
});

test('area validation allows at most 25% above the requested area', () => {
    const grid = createEmptyGrid();
    const areaTiles = ['floor', 'bathroom', 'living', 'bedroom', 'garage', 'kitchen', 'garden'];
    areaTiles.forEach((type, x) => {
        grid[0][x] = { type, rotation: 0 };
    });

    let result = validateRequirements(grid, { area: 1 })
        .find(requirement => requirement.key === 'area');
    assert.equal(result.actual, 7);

    grid[0][7] = { type: 'wall', rotation: 0 };
    result = validateRequirements(grid, { area: 1 })
        .find(requirement => requirement.key === 'area');
    assert.equal(result.actual, 7);

    grid[0][8] = { type: 'floor', rotation: 0 };
    result = validateRequirements(grid, { area: 6 })
        .find(requirement => requirement.key === 'area');
    assert.equal(result.actual, 8);
    assert.equal(result.valid, true);

    grid[0][9] = { type: 'bedroom', rotation: 0 };
    result = validateRequirements(grid, { area: 6 })
        .find(requirement => requirement.key === 'area');
    assert.equal(result.valid, false);
});

test('deadline extension applies the stated one-time terms', () => {
    const project = { client: { deadline: 40, budget: 20000 } };
    const construction = {
        money: 1500,
        deadlineExtension: 0,
        extensionUsed: false,
        extensionCost: 0
    };

    assert.deepEqual(deadlineExtensionTerms(project), { days: 10, cost: 1000 });
    assert.equal(requestDeadlineExtension(construction, project).ok, true);
    assert.equal(construction.money, 500);
    assert.equal(construction.deadlineExtension, 10);
    assert.equal(requestDeadlineExtension(construction, project).ok, false);
});

test('accelerated construction costs 50% more and halves effort', () => {
    const grid = createEmptyGrid();
    grid[0][0] = { type: 'wall', rotation: 0 };
    const construction = createConstruction(5000);
    construction.money = 225;
    construction.bag = 3;
    const built = new Set();
    const check = checkBuild({
        grid,
        construction,
        built,
        player: 1,
        depot: 1,
        target: 0,
        accelerated: true
    });

    assert.equal(buildCost({ cost: 150 }, true), 225);
    assert.equal(check.ok, true);
    applyBuild(grid, construction, 0, true);
    assert.equal(construction.money, 0);
    assert.equal(construction.effort, 1);
    assert.equal(construction.acceleratedTiles, 1);
});

test('client can approve a complete project and not an incomplete one', () => {
    const grid = createEmptyGrid();
    grid[0][0] = { type: 'floor', rotation: 0 };
    const project = createProject({
        name: 'Casa completa',
        budget: 5000,
        deadline: 20,
        style: 'modern',
        notes: '',
        floors: 1,
        requirements: { area: 1 }
    });
    project.floorPlan = buildFloorPlan(grid, 1);
    const construction = createConstruction(5000);
    construction.money = 4950;
    construction.built = [0];
    construction.effort = 1;

    const completed = prepareClientReview({ ...project, construction });
    assert.equal(completed.results.approved, true);

    const incomplete = prepareClientReview({
        ...project,
        construction: { ...construction, built: [] }
    });
    assert.equal(incomplete.results.approved, false);
    assert.equal(incomplete.results.completed, false);
});

test('legacy browser saves are migrated into the current storage key', () => {
    const previousDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const values = new Map([
        ['houseBuilder_project', JSON.stringify({
            game: 'House Builder',
            project: { name: 'Casa antiga' },
            client: {},
            floorPlan: { grid: [[{ type: 'floor' }]] }
        })],
        ['houseBuilder_construction', JSON.stringify({ money: 2500, built: [] })]
    ]);

    const storage = {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value)
    };
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        writable: true,
        value: storage
    });

    try {
        const migrated = loadLocal();

        assert.equal(migrated.project.project.name, 'Casa antiga');
        assert.deepEqual(migrated.draft, migrated.project.floorPlan.grid);
        assert.equal(migrated.construction.money, 2500);
        assert.ok(values.has('houseBuilder_v2'));
    } finally {
        if (previousDescriptor) {
            Object.defineProperty(globalThis, 'localStorage', previousDescriptor);
        } else {
            delete globalThis.localStorage;
        }
    }
});
