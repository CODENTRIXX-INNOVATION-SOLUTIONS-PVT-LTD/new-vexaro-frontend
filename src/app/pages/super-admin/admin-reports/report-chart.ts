import { Component, computed, DestroyRef, effect, ElementRef, inject, input, viewChild } from '@angular/core';
import Chart from 'chart.js/auto';
import { formatRupees } from './report-tab';

export interface ChartPoint {
  label: string;
  value: number;
}

/** Single-series bar chart that says so when there is nothing to draw. */
@Component({
  selector: 'app-report-chart',
  template: `
    <canvas #canvas role="img" [attr.aria-label]="name()" [hidden]="isEmpty()"></canvas>
    @if (isEmpty()) {
      <p>{{ loading() ? 'Loading…' : emptyText() }}</p>
    }
  `,
  styles: `
    :host { display: block; position: relative; height: 300px; }
    p { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; color: #64748b; }
  `,
})
export class ReportChart {
  readonly name = input.required<string>();
  readonly points = input.required<ChartPoint[]>();
  readonly emptyText = input('No data for this period');
  readonly loading = input(false);
  readonly horizontal = input(false);
  readonly money = input(false);

  readonly isEmpty = computed(() => !this.points().some((point) => point.value > 0));

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart?: Chart;

  constructor() {
    effect(() => this.draw());
    inject(DestroyRef).onDestroy(() => this.chart?.destroy());
  }

  private draw(): void {
    this.chart?.destroy();
    this.chart = undefined;
    if (this.isEmpty()) return;

    const points = this.points();
    const format = (value: number | string) =>
      this.money() ? formatRupees(Number(value)) : Number(value).toLocaleString('en-IN');
    const values = { beginAtZero: true, ticks: { precision: this.money() ? undefined : 0, callback: format } };
    const labels = { grid: { display: false } };

    this.chart = new Chart(this.canvas().nativeElement, {
      type: 'bar',
      data: {
        labels: points.map((point) => point.label),
        datasets: [{
          label: this.name(),
          data: points.map((point) => point.value),
          backgroundColor: 'rgb(11, 74, 111)',
          borderRadius: 4,
          maxBarThickness: 28,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: this.horizontal() ? 'y' : 'x',
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (item) => format(item.raw as number) } },
        },
        scales: this.horizontal() ? { x: values, y: labels } : { x: labels, y: values },
      },
    });
  }
}
