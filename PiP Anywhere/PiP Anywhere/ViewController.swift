//
//  ViewController.swift
//  PiP Anywhere
//
//  Created by Muhammed Nazeem on 9/5/26.
//

import Cocoa
import SafariServices
import WebKit

let extensionBundleIdentifier = "com.n4ze3m.pipanywhere.Extension"

class ViewController: NSViewController, WKNavigationDelegate, WKScriptMessageHandler {

    @IBOutlet var webView: WKWebView!

    override func viewDidLoad() {
        super.viewDidLoad()

        self.webView.navigationDelegate = self

        self.webView.configuration.userContentController.add(self, name: "controller")

        self.webView.loadFileURL(Bundle.main.url(forResource: "Main", withExtension: "html")!, allowingReadAccessTo: Bundle.main.resourceURL!)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: extensionBundleIdentifier) { (state, error) in
            guard let state = state, error == nil else {
                // Insert code to inform the user that something went wrong.
                return
            }

            DispatchQueue.main.async {
                if #available(macOS 13, *) {
                    webView.evaluateJavaScript("show(\(state.isEnabled), true)")
                } else {
                    webView.evaluateJavaScript("show(\(state.isEnabled), false)")
                }
            }
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let command = message.body as? String else { return }

        switch command {
        case "open-preferences":
            SFSafariApplication.showPreferencesForExtension(withIdentifier: extensionBundleIdentifier) { _ in
                DispatchQueue.main.async {
                    NSApplication.shared.terminate(nil)
                }
            }

        default:
            // "open:<url>", restricted to the destinations this app ships.
            let allowed = [
                "https://ko-fi.com/n4ze3m",
                "https://github.com/n4ze3m/pip-anywhere",
                "https://x.com/n4ze3m"
            ]
            guard command.hasPrefix("open:") else { return }
            let target = String(command.dropFirst("open:".count))
            guard allowed.contains(target), let url = URL(string: target) else { return }
            NSWorkspace.shared.open(url)
        }
    }

}
