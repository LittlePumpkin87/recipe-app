import { Component, input } from '@angular/core';
import { CTA, LinkComponent } from 'pumpkin-library';

@Component({
  imports: [LinkComponent],
  selector: 'recipe-footer',
  styleUrl: './footer.scss',
  templateUrl: './footer.html',
})
export class Footer {
  links = input<CTA[]>([
    {
      label: 'Impressum',
      href: '/impressum',
      type: 'internal',
    },
    {
      label: 'Datenschutz',
      href: '/datenschutz',
      type: 'internal',
    },
    {
      label: 'Source Code',
      href: 'https://github.com/LittlePumpkin87/recipe-app',
      type: 'external',
    },
    {
      label: 'Lizenz',
      href: 'https://github.com/LittlePumpkin87/recipe-app/blob/main/LICENSE',
      type: 'external',
    },
  ]);
}
