import { REQUIREMENTS } from '../config/gameConfig.js';
import { state, subscribe, persist, completePlan } from '../core/gameState.js';
import { createEmptyGrid, validateRequirements } from '../core/planRules.js';
import { exportProject } from '../services/projectService.js';
import { PlanRenderer } from '../rendering/PlanRenderer.js';
import { cellFromEvent } from '../rendering/createPixiApp.js';
import { byId, escapeHTML, notify, bindImport } from '../ui/helpers.js';

export class ArchitectScreen {
    constructor(app) {
        this.renderer = new PlanRenderer();
        this.tool = 'floor';
        this.rotation = 0;
        this.stroke = null;

        app.stage.addChild(this.renderer.container);

        this.bindCanvas(app);
        this.bindControls();

        subscribe(() => this.refresh());
        this.refresh();
    }

    bindCanvas(app) {
        app.stage.on('pointerdown', event => {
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
            if (!confirm('Deseja apagar toda a planta?')) return;

            state.draft = createEmptyGrid();
            persist();
            this.renderPlan();
        });

        byId('save-plan').addEventListener('click', () => this.savePlan());

        bindImport('architect-import');
    }

    savePlan() {
        if (!state.project) {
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
        this.renderBrief();
        this.renderPlan();
    }

    renderPlan() {
        this.renderer.draw(state.draft);
        this.renderValidation();
    }

    renderBrief() {
        const info = byId('brief-info');
        const status = byId('editor-status');

        if (!state.project) {
            info.textContent = 'Nenhum projeto carregado.';
            status.textContent = 'Aguardando projeto';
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

        if (!state.project) {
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
                <span class="${result.valid ? 'good' : 'bad'}">
                    ${result.actual}/${result.required} ${result.valid ? '✓' : '✗'}
                </span>
            </div>
        `).join('') + `<hr><strong>${Math.round(done / results.length * 100)}% dos requisitos atendidos</strong>`;

        feedback.textContent = pending.length
            ? `REQ: faltam ${pending.map(result => result.label.toLowerCase()).join(', ')}. Corrigir agora reduz o risco de retrabalho durante a construção.`
            : 'REQ: todos os critérios do briefing estão representados. Esta verificação antes da construção ajuda a prevenir retrabalho na entrega.';
    }
}