import { REQUIREMENTS } from '../config/gameConfig.js';
import { state, subscribe, persist, completePlan } from '../core/gameState.js';
import { createEmptyGrid, validateRequirements } from '../core/planRules.js';
import { estimatePlan } from '../core/balanceRules.js';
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

        const over = this.compareWithBrief().filter(item => item.value > item.limit);

        if (over.length && !confirm(
            `A planta passa do que o cliente disponibilizou:\n${over
                .map(item => `- ${item.label}: ${item.value} de ${item.limit}`)
                .join('\n')}\n\nConcluir mesmo assim?`
        )) {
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

    compareWithBrief() {
        const estimate = estimatePlan(state.draft);
        const { budget, materials, deadline } = state.project.client;

        return [
            { label: 'Custo', value: estimate.money, limit: budget },
            { label: 'Materiais', value: estimate.materials, limit: materials },
            { label: 'Dias', value: estimate.days, limit: deadline }
        ];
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

        const { project, client, clientReview } = state.project;

        status.textContent = `Editando: ${project.name}`;
        info.innerHTML = `
            <strong>${escapeHTML(project.name)}</strong><br>
            Estilo: ${escapeHTML(client.style)}<br>
            Orçamento: $${client.budget}<br>
            Prazo: ${client.deadline} dias<br>
            Materiais: ${client.materials}
            <hr>
            ${Object.entries(REQUIREMENTS)
                .map(([key, label]) => `${label}: ${client.requirements[key]}`)
                .join('<br>')}
            <hr>
            ${escapeHTML(client.notes || 'Sem observações.')}
            ${clientReview
                ? `<hr><strong>Resposta do cliente:</strong> ${escapeHTML(clientReview.notes)}`
                : ''}
        `;
    }

    renderValidation() {
        const element = byId('validation-results');

        if (!state.project) {
            element.textContent = 'Importe um briefing para começar.';
            return;
        }

        const results = validateRequirements(state.draft, state.project.client.requirements);
        const done = results.filter(result => result.valid).length;

        const forecast = this.compareWithBrief().map(item => `
            <div class="requirement">
                <span>${item.label} previsto</span>
                <span class="${item.value > item.limit ? 'bad' : 'good'}">${item.value}/${item.limit}</span>
            </div>
        `).join('');

        element.innerHTML = results.map(result => `
            <div class="requirement">
                <span>${result.label}</span>
                <span class="${result.valid ? 'good' : 'bad'}">
                    ${result.actual}/${result.required} ${result.valid ? '✓' : '✗'}
                </span>
            </div>
            ${!result.valid && result.problems.length
                ? `<small class="warning">Há cômodo ${result.problems.join(', ')}.</small>`
                : ''}
        `).join('')
            + `<hr><strong>${Math.round(done / results.length * 100)}% dos requisitos atendidos</strong><hr>`
            + forecast;
    }
}