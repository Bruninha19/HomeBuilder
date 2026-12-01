import { REQUIREMENTS } from '../config/gameConfig.js';
import { createProject, exportProject } from '../services/projectService.js';
import { byId, notify } from '../ui/helpers.js';

function formatarOrcamento(valor) {
    return Number(valor).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

export class ClientScreen {
    constructor() {
        byId('random-client').addEventListener('click', () => this.generateRandomClient());
        byId('export-json').addEventListener('click', () => this.createBrief());
    }

    generateRandomClient() {
        const integer = (minimum, maximum) =>
            Math.floor(Math.random() * (maximum - minimum + 1)) + minimum;
        const choose = values => values[integer(0, values.length - 1)];

        byId('project-name').value = choose([
            'Residência Moderna',
            'Casa da Família',
            'Refúgio de Férias',
            'Casa dos Sonhos',
            'Lar Sustentável'
        ]);
        byId('project-budget').value = formatarOrcamento(integer(7, 24) * 5000);
        byId('project-deadline').value = integer(20, 75);
        byId('project-style').value = choose([
            'modern',
            'classic',
            'rustic',
            'industrial',
            'minimalist'
        ]);
        byId('req-bedroom').value = integer(1, 5);
        byId('req-bathroom').value = integer(1, 3);
        byId('req-living').value = integer(1, 2);
        byId('req-kitchen').value = integer(1, 2);
        byId('req-garage').value = integer(0, 2);
        byId('req-window').value = integer(4, 12);
        byId('req-area').value = integer(120, 420);
        byId('project-floors').value = Math.random() < 0.45 ? 2 : 1;
        byId('project-notes').value = choose([
            'Priorizar iluminação natural e ventilação.',
            'Usar materiais de baixa manutenção.',
            'Criar espaços acessíveis para toda a família.',
            'Aproveitar ao máximo a área disponível.'
        ]);

        notify('Novo cliente gerado!');
    }

    createBrief() {
        const fields = [
            byId('project-name'),
            byId('project-budget'),
            byId('project-deadline'),
            byId('project-style'),
            byId('project-floors'),
            ...Object.keys(REQUIREMENTS).map(key => byId(`req-${key}`))
        ];
        const invalidField = fields.find(field => !field.checkValidity());

        if (invalidField) {
            invalidField.reportValidity();
            return;
        }

        const project = createProject({
            name: byId('project-name').value,
            budget: byId('project-budget').value,
            deadline: byId('project-deadline').value,
            style: byId('project-style').value,
            notes: byId('project-notes').value,
            floors: byId('project-floors').value,
            requirements: Object.fromEntries(
                Object.keys(REQUIREMENTS).map(key => [key, byId(`req-${key}`).value])
            )
        });

        exportProject(project, 'briefing');
        notify('Briefing criado e exportado!');
    }
}
