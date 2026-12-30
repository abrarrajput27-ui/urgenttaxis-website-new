'use client';

import ModernDateTimePicker from '@/components/admin/ModernDateTimePicker';

interface SplitDateTimeInputProps {
  value?: string;
  defaultValue?: string;
  onChange?: (combinedValue: string) => void;
  required?: boolean;
  className?: string;
  dateLabel?: string;
  timeLabel?: string;
}

export default function SplitDateTimeInput({
  value,
  defaultValue = '',
  onChange,
  className = '',
}: SplitDateTimeInputProps) {
  const current = value !== undefined ? value : defaultValue;
  const [datePart, timePart] = (current || '').split('T');
  const safeDate = datePart || '';
  const safeTime = (timePart || '').slice(0, 5);

  function update(nextDate: string, nextTime: string) {
    if (!onChange) return;
    if (!nextDate && !nextTime) {
      onChange('');
      return;
    }
    const d = nextDate || new Date().toISOString().slice(0, 10);
    const t = nextTime || '09:00';
    onChange(`${d}T${t}`);
  }

  return (
    <div className={className}>
      <ModernDateTimePicker
        date={safeDate}
        time={safeTime}
        onDateChange={(d) => update(d, safeTime)}
        onTimeChange={(t) => update(safeDate, t)}
      />
    </div>
  );
}
