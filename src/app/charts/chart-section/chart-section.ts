import { AfterViewInit, Component, inject, signal } from '@angular/core';
import Chart from 'chart.js/auto';
import { CourierCount, DashboardService } from '../../services/dashboard.service';

@Component({
  selector: 'app-chart-section',
  standalone: true,
  imports: [],
  templateUrl: './chart-section.html',
  styleUrl: './chart-section.css',
})
export class ChartSection implements AfterViewInit {
  private dashboardService = inject(DashboardService);

  /** Shown in place of the Top Couriers chart when there is nothing to draw. */
  courierMessage = signal('');

  ngAfterViewInit(): void {
    this.dashboardService.getShipmentChartData().subscribe({
      next: ({ lineChart, topCouriers }) => {
        this.renderLineChart(lineChart);
        if (topCouriers.length) {
          this.renderCourierChart(topCouriers);
        } else {
          this.courierMessage.set('No courier bookings yet');
        }
      },
      error: (error) => {
        console.error('Error fetching chart data:', error);
        // Fallback to empty charts on error
        this.renderLineChart({
          labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
          datasets: [{ label: 'Shipments', data: [0, 0, 0, 0, 0, 0, 0], borderColor: '#2196f3', backgroundColor: '#2196f3', tension: 0.4 }]
        });
        this.courierMessage.set('Could not load couriers');
      }
    });
  }

  private renderLineChart(data: any): void {
    new Chart('shipmentChart', {
      type: 'line',
      data: {
        labels: data.labels,
        datasets: data.datasets
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'top'
          }
        },
        scales: {
          y: {
            beginAtZero: true
          }
        }
      }
    });
  }

  private renderCourierChart(couriers: CourierCount[]): void {
    new Chart('courierChart', {
      type: 'bar',
      data: {
        labels: couriers.map((c) => c.courier),
        datasets: [{
          label: 'Shipments',
          data: couriers.map((c) => c.count),
          backgroundColor: '#0b4a6f',
          borderRadius: 4,
          maxBarThickness: 28
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: 'Shipments' } },
          y: { grid: { display: false } }
        }
      }
    });
  }
}
