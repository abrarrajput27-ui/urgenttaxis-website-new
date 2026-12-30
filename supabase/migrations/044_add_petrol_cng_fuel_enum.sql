-- Add 'Petrol+CNG' to fuel_type_enum so Fleet and Variants persist dual-fuel vehicles accurately
ALTER TYPE public.fuel_type_enum ADD VALUE IF NOT EXISTS 'Petrol+CNG';
