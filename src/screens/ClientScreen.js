import { REQUIREMENTS } from '../config/gameConfig.js';
import { loadProject, state } from '../core/gameState.js';
import { generateClient } from '../core/clientGenerator.js';
import { createProject, exportProject } from '../services/projectService.js';
import { byId, notify } from '../ui/helpers.js';

export class ClientScreen {
    constructor() {
        byId('export-json').addEventListener('click', () => this.createBrief());
        byId('random-client').addEventListener('click', () => {
            this.fillRandomClient();
            notify('Novo cliente gerado!');
        });

        this.fillRandomClient();
    }

    fillRandomClient() {
        const client = generateClient();

        for (const field of ['name', 'style', 'budget', 'deadline', 'materials', 'notes']) {
            byId(`project-${field}`).value = client[field];
        }

        Object.keys(REQUIREMENTS).forEach(key => {
            byId(`req-${key}`).value = client.requirements[key];
        });
    }

    createBrief() {
        const project = createProject({
            name: byId('project-name').value,
            budget: byId('project-budget').value,
            deadline: byId('project-deadline').value,
            materials: byId('project-materials').value,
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
