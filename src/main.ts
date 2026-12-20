import { app } from 'electron';
import started from 'electron-squirrel-startup';
import { runMainApp } from './main/run';

if (started) {
  app.quit();
} else {
  void runMainApp();
}
