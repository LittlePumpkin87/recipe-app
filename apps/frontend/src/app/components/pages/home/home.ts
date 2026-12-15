import { Component } from '@angular/core';
import { Dashboard } from '../../organisms/dashboard/dashboard';

@Component({
  imports: [Dashboard],
  selector: 'recipe-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {}
