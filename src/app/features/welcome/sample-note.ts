import { Component, computed, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { Session } from '../../core/session';
import { Notice } from '../../ui/basics';

const WORDS: Record<string, string> = {
  en: 'This is a sample to try. The hospital and everyone in it are invented. Do not type real patient details. Everything is forgotten when you reload the page.',
  hi: 'यह आज़माने के लिए एक नमूना है। अस्पताल और इसमें सभी लोग काल्पनिक हैं। असली मरीज़ की जानकारी न लिखें। पेज दोबारा खोलने पर सब मिट जाता है।',
  kn: 'ಇದು ಪ್ರಯತ್ನಿಸಲು ಒಂದು ಮಾದರಿ. ಆಸ್ಪತ್ರೆ ಮತ್ತು ಇಲ್ಲಿರುವ ಎಲ್ಲರೂ ಕಾಲ್ಪನಿಕ. ನಿಜವಾದ ರೋಗಿಗಳ ವಿವರ ಬರೆಯಬೇಡಿ. ಪುಟವನ್ನು ಮತ್ತೆ ತೆರೆದಾಗ ಎಲ್ಲವೂ ಅಳಿಸಿಹೋಗುತ್ತದೆ.',
  te: 'ఇది ప్రయత్నించడానికి ఒక నమూనా. ఆసుపత్రి, ఇందులోని అందరూ కల్పితం. నిజమైన రోగుల వివరాలు రాయవద్దు. పేజీని మళ్లీ తెరిస్తే అన్నీ చెరిగిపోతాయి.',
};

/** Only in the preview build, which anyone with the link can open: says that nothing here is real. */
@Component({ selector: 'sc-sample-note', imports: [Notice], template: `@if (shown) {<sc-notice tone="warn">{{ text() }}</sc-notice>}`, styles: `:host:empty { display: none; }` })
export class SampleNote { protected readonly shown = environment.preview; private readonly app = inject(Session); protected readonly text = computed(() => WORDS[this.app.lang()] ?? WORDS['en']); }
