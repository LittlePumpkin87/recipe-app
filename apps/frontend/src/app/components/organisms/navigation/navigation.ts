import { Component, input } from '@angular/core';
import { CTA, LinkComponent } from 'pumpkin-library';

@Component({
  imports: [LinkComponent],
  selector: 'recipe-navigation',
  styleUrl: './navigation.scss',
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
      label: 'Rezepte',
      href: '/rezepte',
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
      label: 'Zutatensuche',
      href: '/zutatensuche',
      type: 'internal',
    },
  ]);
}
