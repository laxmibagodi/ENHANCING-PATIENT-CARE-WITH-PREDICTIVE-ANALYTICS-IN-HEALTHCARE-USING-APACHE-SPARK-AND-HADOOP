import { useEffect, useRef } from 'react';
import Chart, { type ChartConfiguration, type ChartType } from 'chart.js/auto';

interface ChartCanvasProps<TType extends ChartType = ChartType> {
  type: TType;
  data: ChartConfiguration<TType>['data'];
  options?: ChartConfiguration<TType>['options'];
  height?: number;
  className?: string;
  ariaLabel?: string;
  updateMode?: 'default' | 'none' | 'active';
}

export function ChartCanvas<TType extends ChartType = ChartType>({
  type,
  data,
  options,
  height = 260,
  className = '',
  ariaLabel = 'Interactive chart',
  updateMode = 'default',
}: ChartCanvasProps<TType>) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<TType> | null>(null);
  const typeRef = useRef<TType>(type);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current && typeRef.current !== type) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    if (!chartRef.current) {
      typeRef.current = type;
      chartRef.current = new Chart(canvas, {
        type,
        data,
        options,
      });
    } else {
      chartRef.current.data = data;
      if (options) {
        chartRef.current.options = options;
      }
      chartRef.current.update(updateMode === 'default' ? undefined : updateMode);
    }
  }, [type, data, options, updateMode]);

  useEffect(() => {
    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, []);

  return (
    <div className={`relative w-full ${className}`} style={{ height }}>
      <canvas ref={canvasRef} aria-label={ariaLabel} role="img" />
    </div>
  );
}
