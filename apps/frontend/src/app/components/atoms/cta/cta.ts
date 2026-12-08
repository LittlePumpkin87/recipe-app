import { Component, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IconComponent } from '../../atoms/icon/icon';
import { RouterModule } from '@angular/router';
import { CTA } from '../../../interfaces/atom.interface';

@Component({
  selector: 'recipe-link',
  imports: [CommonModule, IconComponent, RouterModule],
  templateUrl: './cta.html',
  styleUrls: ['./cta.scss'],
})
export class LinkComponent {
  item = input<CTA>();
}
