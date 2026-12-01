// Fonte única dos dados do jogo, compartilhada pelas três telas
import { createEmptyGrid, sanitizeGrid, buildFloorPlan } from './planRules.js';
import { createConstruction } from './constructionRules.js';
import { saveLocal, loadLocal } from '../services/persistence.js';
import { parseProject, parseConstruction } from '../services/projectService.js';

export const state = {
    project: null,
    draft: createEmptyGrid(), 
    construction: null      
};

const listeners = new Set();

export function subscribe(listener) {
    listeners.add(listener);
}

function emit() {
    listeners.forEach(listener => listener());
}

export function persist() {
    saveLocal({
        project: state.project,
        draft: state.draft,
        construction: state.construction
    });
}

export function loadProject(data) {
    const project = parseProject(data);

    state.project = project;
    state.draft = sanitizeGrid(project.floorPlan?.grid);
    state.construction = project.floorPlan
        ? parseConstruction(data.construction, project)
        : null;

    persist();
    emit();
}

export function completePlan() {
    state.project.floorPlan = buildFloorPlan(
        state.draft,
        state.project.client.floors
    );
    state.project.project.status = 'designed';
    state.construction = createConstruction(state.project.client.budget);

    persist();
    emit();
}

export function restore() {
    const saved = loadLocal();

    if (!saved) return;

    try {
        if (saved.project) {
            loadProject({ ...saved.project, construction: saved.construction });
        }

        if (saved.draft) state.draft = sanitizeGrid(saved.draft);
        persist();
        emit();
    } catch (error) {
        console.warn('Não foi possível restaurar o projeto salvo:', error);
    }
}