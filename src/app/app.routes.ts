import { Routes } from '@angular/router';

// All section switching is handled smoothly within the App shell while preserving
// clean URL paths both at root (/) and under /zodiak/* for subpath deployments.
export const routes: Routes = [
  { path: '', pathMatch: 'full', children: [] },
  { path: 'kalkulator', children: [] },
  { path: 'ensiklopedia', children: [] },
  { path: 'dokumen', children: [] },
  { path: 'zodiak', children: [] },
  { path: 'zodiak/kalkulator', children: [] },
  { path: 'zodiak/ensiklopedia', children: [] },
  { path: 'zodiak/dokumen', children: [] },
  { path: '**', redirectTo: '' },
];
