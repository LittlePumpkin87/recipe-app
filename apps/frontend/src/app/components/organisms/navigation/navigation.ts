import { Component, input } from '@angular/core';
import { CTA, LinkComponent } from 'pumpkin-library';

@Component({
  imports: [LinkComponent],
  selector: 'recipe-navigation',
  styleUrl: './navigation.css',
  templateUrl: './navigation.html',
})
export class Navigation {
  links = input<CTA[]>([
    {
      label: 'Küche',
      href: '/',
      type: 'internal',
    },
    {
      label: 'Kochbuch',
      href: '/kochbuch',
      type: 'internal',
    },
    {
      label: 'Wochenplaner',
      href: '/wochenplaner',
      type: 'internal',
    },
    {
      label: 'Einkaufsliste',
      href: '/einkaufsliste',
      type: 'internal',
    },
    {
      label: 'Einstellungen',
      href: '/einstellungen',
      type: 'internal',
    },
  ]);
}
