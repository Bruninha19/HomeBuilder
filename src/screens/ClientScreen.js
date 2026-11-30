import { REQUIREMENTS } from '../config/gameConfig.js';
import { loadProject, state } from '../core/gameState.js';
import { createProject, exportProject } from '../services/projectService.js';
import { byId, notify } from '../ui/helpers.js';

export class ClientScreen {
    constructor() {
        byId('export-json').addEventListener('click', () => this.createBrief());
    }

    createBrief() {
        const project = createProject({
            name: byId('project-name').value,
            budget: byId('project-budget').value,
            deadline: byId('project-deadline').value,
            style: byId('project-style').value,
            notes: byId('project-notes').value,
            requirements: Object.fromEntries(
                Object.keys(REQUIREMENTS).map(key => [key, byId(`req-${key}`).value])
            )
        });

        loadProject(project);
        exportProject(state.project, 'briefing');
        notify('Briefing criado e exportado!');
    }
}