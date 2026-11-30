import { reviewConstruction } from '../core/reviewRules.js';
import { parseProject, parseConstruction, exportProject } from '../services/projectService.js';
import { readJSONFile } from '../services/persistence.js';
import { PlanRenderer } from '../rendering/PlanRenderer.js';
import { byId, escapeHTML, notify } from '../ui/helpers.js';

export class ClientReviewScreen {
    constructor(app) {
        this.renderer = new PlanRenderer();
        this.project = null;
        this.construction = null;

        app.stage.addChild(this.renderer.container);

        byId('client-review-import').addEventListener('change', event => this.importFile(event.target));
        byId('approve-construction').addEventListener('click', () => this.decide('approved'));
        byId('request-construction-changes')
            .addEventListener('click', () => this.decide('adjustments-requested'));
        byId('export-client-review').addEventListener('click', () => {
            exportProject(this.project, 'resposta-cliente', this.construction);
        });
    }

    async importFile(input) {
        const file = input.files[0];

        if (!file) return;

        try {
            const data = await readJSONFile(file);

            if (!data?.floorPlan || !Array.isArray(data.construction?.built)) {
                throw new Error('Este arquivo não contém uma construção para validar.');
            }

            this.project = parseProject(data);
            this.construction = parseConstruction(data.construction, this.project);

            byId('client-review-notes').value = this.project.clientReview?.notes || '';
            this.render();
            notify('Obra carregada para validação.');
        } catch (error) {
            alert(`Erro ao validar arquivo: ${error.message}`);
        } finally {
            input.value = '';
        }
    }

    decide(status) {
        const approved = status === 'approved';

        if (!this.project) return;

        if (approved && !reviewConstruction(this.project, this.construction).approved) {
            notify('A obra não atende a todos os critérios para aprovação.');
            return;
        }

        this.project.clientReview = {
            status,
            reviewedAt: new Date().toISOString(),
            notes: byId('client-review-notes').value.trim()
                || (approved ? 'Obra aprovada pelo cliente.' : 'A obra precisa de ajustes.')
        };
        this.project.project.status = approved ? 'client-approved' : 'adjustments-requested';

        this.render();
        notify(approved ? 'Obra aprovada.' : 'Ajustes solicitados.');
    }

    render() {
        const { project, client, floorPlan, clientReview } = this.project;
        const review = reviewConstruction(this.project, this.construction);

        const row = (label, value, valid) => `
            <div class="requirement">
                <span>${label}</span>
                <span class="${valid ? 'good' : 'bad'}">${value} ${valid ? '✓' : '✗'}</span>
            </div>
        `;

        byId('client-review-content').classList.remove('hidden');
        byId('client-review-project-name').textContent = project.name;
        byId('client-review-info').textContent =
            `Obra recebida: ${project.name}. Confira os itens e registre sua decisão abaixo.`;

        byId('client-review-results').innerHTML = `
            <h3>Requisitos do cliente</h3>
            ${review.results.map(r => row(r.label, `${r.actual}/${r.required}`, r.valid)).join('')}
            <hr>
            ${row('Obra concluída', `${review.builtCount}/${review.total}`, review.completed)}
            ${row('Orçamento', `sobrou $${this.construction.money} de $${client.budget}`, review.withinBudget)}
            ${row('Prazo', `${review.days}/${client.deadline} dias`, review.withinDeadline)}
        `;

        byId('client-review-brief').innerHTML =
            `<strong>Briefing:</strong> ${escapeHTML(client.notes || 'Sem observações.')}`;

        this.renderer.draw(floorPlan.grid, new Set(this.construction.built));

        byId('approve-construction').disabled = !review.approved;
        byId('request-construction-changes').disabled = false;
        byId('export-client-review').classList.toggle('hidden', !clientReview);

        let status = review.approved
            ? 'Todos os critérios foram atendidos. Você pode aprovar a obra.'
            : 'Há critérios pendentes. Você pode solicitar ajustes.';

        if (clientReview) {
            status = clientReview.status === 'approved'
                ? 'Esta obra foi aprovada pelo cliente.'
                : 'O cliente solicitou ajustes nesta obra.';
        }

        byId('client-review-status').textContent = status;
    }
}
