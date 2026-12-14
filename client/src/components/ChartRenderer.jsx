import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  PointElement,
  LineElement,
} from 'chart.js';
import { Bar, Pie, Line } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  PointElement,
  LineElement
);

const PALETTE = [
  '#3b82f6',
  '#14b8a6',
  '#f59e0b',
  '#8b95a7',
  '#ef4444',
  '#38bdf8',
];

export default function ChartRenderer({ chartType, data, title }) {
  if (!data || !data.length) return null;

  const isPie = chartType === 'pie';
  const chartData = {
    labels: data.map((d) => d.label),
    datasets: [
      {
        label: title || 'Value',
        data: data.map((d) => d.value),
        backgroundColor: isPie
          ? data.map((_, idx) => PALETTE[idx % PALETTE.length])
          : 'rgba(59, 130, 246, 0.8)',
        borderColor: isPie ? '#161b22' : '#3b82f6',
        borderWidth: isPie ? 2 : 1.5,
        borderRadius: chartType === 'bar' ? 4 : 0,
        tension: chartType === 'line' ? 0.25 : 0,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: isPie,
        position: 'bottom',
        labels: {
          color: '#a6b0c0',
          boxWidth: 10,
          padding: 14,
          font: {
            family: "'IBM Plex Sans', sans-serif",
            size: 12,
          },
        },
      },
      title: {
        display: !!title,
        text: title,
        color: '#edf1f7',
        align: 'start',
        padding: { bottom: 12 },
        font: {
          family: "'IBM Plex Sans', sans-serif",
          size: 13,
          weight: '600',
        },
      },
      tooltip: {
        backgroundColor: '#11151c',
        borderColor: '#364052',
        borderWidth: 1,
        titleColor: '#edf1f7',
        bodyColor: '#a6b0c0',
        padding: 10,
        cornerRadius: 6,
      },
    },
    scales: !isPie
      ? {
          y: {
            beginAtZero: true,
            ticks: {
              color: '#a6b0c0',
              font: { family: "'IBM Plex Sans', sans-serif", size: 11 },
            },
            grid: { color: '#262d3a' },
            border: { display: false },
          },
          x: {
            ticks: {
              color: '#a6b0c0',
              font: { family: "'IBM Plex Sans', sans-serif", size: 11 },
            },
            grid: { display: false },
            border: { color: '#262d3a' },
          },
        }
      : {},
  };

  return (
    <div className="chart-frame">
      {chartType === 'bar' && <Bar data={chartData} options={options} />}
      {chartType === 'pie' && <Pie data={chartData} options={options} />}
      {chartType === 'line' && <Line data={chartData} options={options} />}
    </div>
  );
}
