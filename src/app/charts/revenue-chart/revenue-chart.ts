import { AfterViewInit, Component, inject, signal } from '@angular/core';
import {
  Chart,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip
} from 'chart.js';
import { DailyRevenue, DashboardService } from '../../services/dashboard.service';

Chart.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip
);

@Component({
  selector: 'app-revenue-chart',
  standalone: true,
  templateUrl: './revenue-chart.html',
  styleUrl: './revenue-chart.css'
})
export class RevenueChart implements AfterViewInit {
  private dashboardService = inject(DashboardService);

  /** Shown in place of the chart when there is nothing to draw. */
  message = signal('');

  ngAfterViewInit(): void {
    this.dashboardService.getDailyRevenue().subscribe({
      next: (days) => {
        if (days.some((day) => day.revenue > 0)) {
          this.renderChart(days);
        } else {
          this.message.set('No revenue in the last 30 days');
        }
      },
      error: (error) => {
        console.error('Error fetching revenue chart data:', error);
        this.message.set('Could not load revenue');
      }
    });
  }

  private renderChart(days: DailyRevenue[]): void {
    const rupees = (value: number | string) => `₹${Number(value).toLocaleString('en-IN')}`;

    new Chart('revenueChart', {
      type: 'bar',
      data: {
        labels: days.map((day) =>
          new Date(day.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
        ),
        datasets: [{
          label: 'Revenue',
          data: days.map((day) => day.revenue),
          backgroundColor: 'rgb(11, 74, 111)',
          borderRadius: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (item) => rupees(item.parsed.y ?? 0) } }
        },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, ticks: { callback: rupees } }
        }
      }
    });
  }
}
