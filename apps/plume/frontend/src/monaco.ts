import * as monaco from 'monaco-editor'
import '../../../../node_modules/monaco-editor/min/vs/editor/editor.main.css'
import { loader } from '@monaco-editor/react'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'
import JsonWorker from 'monaco-editor/language/json/json.worker.js?worker'
import CssWorker from 'monaco-editor/language/css/css.worker.js?worker'
import HtmlWorker from 'monaco-editor/language/html/html.worker.js?worker'
import TsWorker from 'monaco-editor/language/typescript/ts.worker.js?worker'

;(self as any).MonacoEnvironment = {
  getWorker(_: any, label: string) {
    switch (label) {
      case 'json': return new JsonWorker()
      case 'css':
      case 'scss':
      case 'less': return new CssWorker()
      case 'html':
      case 'handlebars':
      case 'razor': return new HtmlWorker()
      case 'typescript':
      case 'javascript': return new TsWorker()
      default: return new EditorWorker()
    }
  }
}

loader.config({ monaco })

export default monaco