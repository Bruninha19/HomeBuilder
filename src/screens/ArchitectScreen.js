import { REQUIREMENTS } from '../config/gameConfig.js';
import { state, subscribe, persist, completePlan, loadProject } from '../core/gameState.js';
import { createEmptyGrid, validateRequirements } from '../core/planRules.js';
import { exportProject } from '../services/projectService.js';
import { PlanRenderer } from '../rendering/PlanRenderer.js';
import { cellFromEvent } from '../rendering/createPixiApp.js';
import { byId, escapeHTML, notify } from '../ui/helpers.js';
import { readJSONFile } from '../services/persistence.js';

export class ArchitectScreen {
    constructor(app) {
        this.renderer = new PlanRenderer();
        this.tool = 'floor';
        this.rotation = 0;
        this.stroke = null;
        this.hasImportedProject = false;

        app.stage.addChild(this.renderer.container);

        this.bindCanvas(app);
        this.bindControls();

        subscribe(() => this.refresh());
        this.refresh();
    }

    bindCanvas(app) {
        app.stage.on('pointerdown', event => {
            if (!this.hasImportedProject) return;

            const cell = cellFromEvent(event);

            if (!cell) return;

            this.stroke = { last: cell, erase: event.button === 2 || this.tool === 'erase' };
            this.paintLine(cell);
        });

        app.stage.on('pointermove', event => {
            const cell = this.stroke && cellFromEvent(event);

            if (cell) this.paintLine(cell);
        });

        const finish = () => {
            if (!this.stroke) return;

            this.stroke = null;
            persist();
        };

        app.stage.on('pointerup', finish);
        app.stage.on('pointerupoutside', finish);
        window.addEventListener('pointercancel', finish);
    }

    paintLine(to) {
        const from = this.stroke.last;
        const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y), 1);

        for (let i = 0; i <= steps; i++) {
            const x = Math.round(from.x + (to.x - from.x) * i / steps);
            const y = Math.round(from.y + (to.y - from.y) * i / steps);

            state.draft[y][x] = this.stroke.erase
                ? null
                : { type: this.tool, rotation: this.rotation };
        }

        this.stroke.last = to;
        this.renderPlan();
    }

    bindControls() {
        const buttons = document.querySelectorAll('.tool-button');

        buttons.forEach(button => {
            button.addEventListener('click', () => {
                buttons.forEach(item => item.classList.remove('active'));
                button.classList.add('active');
                this.tool = button.dataset.tool;
            });
        });

        byId('rotate-tool').addEventListener('click', () => {
            this.rotation = (this.rotation + 90) % 360;
            notify(`Rotação: ${this.rotation}°`);
        });

        byId('clear-plan').addEventListener('click', () => {
            byId('clear-plan-dialog').showModal();
        });

        byId('cancel-clear-plan').addEventListener('click', () => {
            byId('clear-plan-dialog').close();
        });

        byId('confirm-clear-plan').addEventListener('click', () => {
            state.draft = createEmptyGrid();
            persist();
            this.renderPlan();
            byId('clear-plan-dialog').close();
            notify('Planta limpa.');
        });

        byId('save-plan').addEventListener('click', () => this.savePlan());

        byId('architect-import').addEventListener('change', async event => {
            const input = event.target;
            const file = input.files[0];

            if (!file) return;

            try {
                loadProject(await readJSONFile(file));
                this.hasImportedProject = true;
                this.refresh();
                notify('Projeto importado!');
            } catch (error) {
                alert(`Erro ao importar JSON: ${error.message}`);
            } finally {
                input.value = '';
            }
        });
    }

    savePlan() {
        if (!this.hasImportedProject || !state.project) {
            notify('Importe ou crie um briefing primeiro.');
            return;
        }

        if (!state.draft.flat().some(Boolean)) {
            notify('A planta está vazia.');
            return;
        }

        if (state.construction?.built.length &&
            !confirm('A obra em andamento será reiniciada. Continuar?')) {
            return;
        }

        completePlan();
        exportProject(state.project, 'planta');
        notify('Planta concluída e exportada!');
    }

    refresh() {
        // Um projeto restaurado do salvamento local já foi importado antes;
        // manter a planta visível após recarregar a página ou o app.
        if (state.project) this.hasImportedProject = true;
        this.renderBrief();
        this.renderPlan();
    }

    renderPlan() {
        this.renderer.draw(this.hasImportedProject ? state.draft : createEmptyGrid());
        this.renderValidation();
    }

    renderBrief() {
        const info = byId('brief-info');
        const status = byId('editor-status');

        if (!this.hasImportedProject || !state.project) {
            info.textContent = 'Importe o briefing do cliente para começar.';
            status.textContent = 'Aguardando importação';
            return;
        }

        const { project, client } = state.project;

        status.textContent = `Editando: ${project.name}`;
        info.innerHTML = `
            <strong>${escapeHTML(project.name)}</strong><br>
            Estilo: ${escapeHTML(client.style)}<br>
            Orçamento: $${client.budget}<br>
            Prazo: ${client.deadline} dias<br>
            Andares: ${client.floors}
            <hr>
            ${Object.entries(REQUIREMENTS)
                .map(([key, label]) => `${label}: ${client.requirements[key]}`)
                .join('<br>')}
            <hr>
            ${escapeHTML(client.notes || 'Sem observações.')}
        `;
    }

    renderValidation() {
        const element = byId('validation-results');
        const feedback = byId('architect-learning-feedback');

        if (!this.hasImportedProject || !state.project) {
            element.textContent = 'Importe um briefing para começar.';
            feedback.textContent = 'REQ: importe o briefing para conferir se cada necessidade do cliente foi representada na planta.';
            return;
        }

        const results = validateRequirements(state.draft, state.project.client.requirements);
        const done = results.filter(result => result.valid).length;
        const pending = results.filter(result => !result.valid);

        element.innerHTML = results.map(result => `
            <div class="requirement">
                <span>${result.label}</span>
                <span class="${((!['area', 'window'].includes(result.key) || result.key === 'area') && result.actual > result.required && result.valid) ? 'warning' : result.valid ? 'good' : 'bad'}">
                    ${result.actual}/${result.required} ${result.valid ? '✓' : '✗'}
                </span>
            </div>
        `).join('') + `<hr><strong>${Math.round(done / results.length * 100)}% dos requisitos atendidos</strong>`;

        feedback.textContent = pending.length
            ? `REQ: faltam ${pending.map(result => result.label.toLowerCase()).join(', ')}. Corrigir agora reduz o risco de retrabalho durante a construção.`
            : 'REQ: todos os critérios do briefing estão representados. Esta verificação antes da construção ajuda a prevenir retrabalho na entrega.';
    }
}
