import { LuCar } from 'react-icons/lu';

type VehicleIconProps = {
  className?: string;
  strokeWidth?: number;
};

/** Side-profile car for vehicle fields in booking / quote UI. */
export const VehicleIcon = ({ className, strokeWidth }: VehicleIconProps) => (
  <LuCar className={className} strokeWidth={strokeWidth} aria-hidden />
);
