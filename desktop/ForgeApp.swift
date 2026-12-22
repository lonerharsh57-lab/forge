import SwiftUI
import WebKit

@main
struct ForgeApp: App {
    var body: some Scene {
        WindowGroup { JournalView().preferredColorScheme(.dark) }
    }
}

struct JournalView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> JournalController { JournalController() }
    func updateUIViewController(_ vc: JournalController, context: Context) {}
}

final class JournalController: UIViewController, WKUIDelegate, WKNavigationDelegate {
    private let fm = FileManager.default
    private let index = Bundle.main.url(forResource: "index", withExtension: "html")!
    private var web: WKWebView!
    private var directory: URL {
        fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Forge")
    }
    private let script = """
    (() => {
      const call=(action,value=null,key=null)=>JSON.parse(prompt("forge", JSON.stringify({action,value,key}))||'{"ok":false}')
      window.forgeDesktop={
        load:()=>call('load'),save:v=>call('save',v),history:()=>call('history'),
        photo:(k,v)=>call('photo',v,k),csv:v=>call('csv',v),export:v=>call('json',v),
        restore:id=>{
          let r=call('read',id)
          if(!r.ok || !validSnapshot(migrate(r.value)))return {ok:false,error:'Invalid version'}
          if(!confirm("Restore this version and keep the previous journal in history?"))return {ok:true}
          const result=call('save',r.value)
          return result.ok?r:result
        }
      }
    })()
    """
    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: .zero, configuration: config)
        web.uiDelegate = self
        web.navigationDelegate = self
        web.isOpaque = false
        view.backgroundColor = .black
        view.addSubview(web)
        web.translatesAutoresizingMaskIntoConstraints = false
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([web.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
           web.trailingAnchor.constraint(equalTo: safe.trailingAnchor),web.topAnchor.constraint(equalTo: safe.topAnchor),
           web.bottomAnchor.constraint(equalTo: safe.bottomAnchor)])
        web.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if url == index { decisionHandler(.allow); return }
        if url.scheme == "https", ["pubmed.ncbi.nlm.nih.gov","www.nin.res.in","fdc.nal.usda.gov"].contains(url.host ?? "") {
            UIApplication.shared.open(url)
        }
        decisionHandler(.cancel)
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: "Forge", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "Restore", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String,
                 defaultText: String?, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (String?) -> Void) {
        guard frame.isMainFrame, frame.request.url == index, prompt == "forge",
              let input = defaultText?.data(using: .utf8),
              let req = (try? JSONSerialization.jsonObject(with: input)) as? [String:Any] else {
            completionHandler(nil); return
        }
        let result: [String:Any]
        do { let value = try process(req); result = ["ok":true,"value":value] }
        catch { result = ["ok":false,"error":error.localizedDescription] }
        let data = try? JSONSerialization.data(withJSONObject: result)
        completionHandler(data.flatMap { String(data:$0,encoding:.utf8) })
    }
    private func process(_ req: [String:Any]) throws -> Any {
        try fm.createDirectory(at: directory, withIntermediateDirectories: true)
        let files = try fm.contentsOfDirectory(atPath:directory.path)
        let ids = files.filter{$0.hasSuffix(".json")}.compactMap{Int($0.dropLast(5))}.sorted(by: >)
        let invalid = CocoaError(.fileReadCorruptFile)
        let value: Any = req["value"] ?? NSNull()
        func location(_ id:Int) -> URL { directory.appendingPathComponent(String(id)+".json") }
        func read(_ id:Int) throws -> Any {
            try JSONSerialization.jsonObject(with: Data(contentsOf:location(id)))
        }
        let action = req["action"] as? String ?? ""
        switch action {
        case "load":
            guard let id = ids.first else {return NSNull()}
            return try read(id)
        case "read":
            guard let id = value as? Int, ids.contains(id) else {throw invalid}
            return try read(id)
        case "history":
            return try ids.map { id -> [String:Any] in
                let attrs = try fm.attributesOfItem(atPath:location(id).path)
                let date = attrs[.modificationDate] as? Date ?? Date.distantPast
                return ["id":id,"date":date.timeIntervalSince1970*1000]
            }
        case "save":
            let data = try JSONSerialization.data(withJSONObject:value,options:.sortedKeys)
            guard data.count <= 20971520 else {throw CocoaError(.fileWriteOutOfSpace)}
            if let last = ids.first, (try? Data(contentsOf:location(last))) == data {return last}
            let id = (ids.first ?? 0)+1
            try data.write(to: location(id),options:[.atomic,.completeFileProtection])
            for old in ids.dropFirst(149) {try? fm.removeItem(at:location(old))}
            return id
        case "photo":
            guard let key = req["key"] as? String else {throw invalid}
            if key == "list" {return files.filter{$0.hasSuffix(".photo")}.map{String($0.dropLast(6))}}
            guard key.range(of:"^[0-9]{4}-[0-9]{2}-[0-9]{2}$",options:.regularExpression) != nil else {throw invalid}
            let file = directory.appendingPathComponent(key+".photo")
            if let text = value as? String {
                if text == "delete" {try fm.removeItem(at:file)}
                else {
                    guard text.hasPrefix("data:image/jpeg;base64,"), !fm.fileExists(atPath:file.path) else {throw invalid}
                    try Data(text.utf8).write(to:file,options:[.atomic,.completeFileProtection])
                }
                return true
            }
            return try String(contentsOf:file,encoding:.utf8)
        case "json","csv":
            let file = fm.temporaryDirectory.appendingPathComponent("Forge-\(UUID().uuidString).\(action)")
            let data: Data
            if let text = value as? String {data = Data(text.utf8)}
            else {data = try JSONSerialization.data(withJSONObject:value)}
            try data.write(to:file,options:[.atomic,.completeFileProtection])
            let share = UIActivityViewController(activityItems:[file],applicationActivities:nil)
            share.popoverPresentationController?.sourceView = view
            share.completionWithItemsHandler = { _,_,_,_ in try? FileManager.default.removeItem(at:file) }
            DispatchQueue.main.async { self.present(share,animated:true) }
            return true
        default: throw invalid
        }
    }
}
