import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Navigation } from './components/organisms/navigation/navigation';
import { Footer } from './components/organisms/footer/footer';

@Component({
  imports: [RouterOutlet, Navigation, Footer],
  selector: 'recipe-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('frontend');
}
