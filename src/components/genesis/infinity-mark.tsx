/** Decorative brand geometry only; no activity, progress or data is implied. */
export function InfinityMark({ className = '' }: { className?: string }) {
  return <svg className={`infinity-mark ${className}`} viewBox='0 0 220 100' fill='none' aria-hidden='true'>
    <ellipse className='infinity-orbit orbit-blue' cx='110' cy='50' rx='99' ry='37'/>
    <ellipse className='infinity-orbit orbit-violet' cx='110' cy='50' rx='94' ry='32'/>
    <path className='infinity-halo neon-blue' d='M110 50C85 7 34 7 34 50s51 43 76 0'/>
    <path className='infinity-halo neon-violet' d='M110 50c25-43 76-43 76 0s-51 43-76 0'/>
    <path className='infinity-tube neon-blue' d='M110 50C85 7 34 7 34 50s51 43 76 0'/>
    <path className='infinity-tube neon-violet' d='M110 50c25-43 76-43 76 0s-51 43-76 0'/>
    <path className='infinity-core' d='M110 50C85 7 34 7 34 50s51 43 76 0 76-43 76 0-51 43-76 0'/>
  </svg>;
}