import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { IconComponent, LinkComponent } from 'pumpkin-library';

@Component({
  imports: [RouterOutlet, LinkComponent, IconComponent],
  selector: 'recipe-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('frontend');
}
