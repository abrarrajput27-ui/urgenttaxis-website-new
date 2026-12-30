'use client';

import { useState } from 'react';
import ModernDatePicker from '@/components/admin/ModernDatePicker';

export default function ModernDateFilterInput({
  name,
  defaultValue = '',
  placeholder = 'Select Date',
  className = '',
}: {
  name: string;
  defaultValue?: string;
  placeholder?: string;
  className?: string;
}) {
  const [val, setVal] = useState(defaultValue);
  return (
    <div className={`min-w-[140px] ${className}`}>
      <input type="hidden" name={name} value={val} />
      <ModernDatePicker value={val} onChange={setVal} placeholder={placeholder} />
    </div>
  );
}
