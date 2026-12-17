// Home page extras: smooth scroll to the file list.
import { $ } from './ui.js';
import './dashboard.js';
$('#get-started')?.addEventListener('click', () => $('#browse').scrollIntoView({ behavior: 'smooth' }));
