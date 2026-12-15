import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Navigation } from './components/organisms/navigation/navigation';

@Component({
  imports: [RouterOutlet, Navigation],
  selector: 'recipe-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('frontend');
}
