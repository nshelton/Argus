from flask import Flask, jsonify, request
from flask_cors import CORS

import math
import json
from typing import List, Tuple, Dict, Any
import re
import time

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig


def getRelatedConcepts(query):
        
    device = "cuda" if torch.cuda.is_available() else "cpu"
    token_start_re = re.compile(r"^ [A-Za-z]")   # leading space + letter
    capital_re     = re.compile(r"^ [A-Z]")      # leading space + capital

    def phrase_hidden(enc_out, layer_index: int, pool: str = "mean"):

        H = enc_out.hidden_states[layer_index][0]  # [seq, d]
        if pool == "mean":
            return H.mean(dim=0)
        elif pool == "last":
            return H[-1]
        else:
            raise ValueError("pool must be 'mean' or 'last'")


    def is_startpiece_token(tokenizer, tok_id: int) -> bool:
        t = tokenizer.convert_ids_to_tokens(tok_id)
        return t.startswith('Ġ') or t[0].isspace()  # 'Ġ' is common space marker; whitespace also works

    def top_related_tokens(
        text: str,
        layer_index: int = 8,  
        topk: int = 50,
        return_k: int = 20,
        pool: str = "mean",
        remove_pcs: int = 0,            # set to 2–5 to try “all-but-the-top”
    ):
        # 1) encode with hidden states
        enc = tokenizer(text, return_tensors="pt").to(device)
        with torch.no_grad():
            out = model(**enc, output_hidden_states=True)

        # 2) pooled phrase vector (semantic)
        h = phrase_hidden(out, layer_index=layer_index, pool=pool)  # [d]

        print(h.shape)
        h = torch.nn.functional.normalize(h, dim=0)                 # unit norm

        # 3) compare to INPUT embeddings (model-agnostic)
        E = model.get_input_embeddings().weight.detach().to(h.device)  # [vocab, d]

        # 4) cosine similarity
        E_norm = torch.nn.functional.normalize(E, dim=1)
        sims = (E_norm @ h)                                      # [vocab]
        topv, topi = torch.topk(sims, k=topk)

        # 5) decode & filter to surface concept-y tokens
        candidates = []
        for s, tok_id in zip(topv.tolist(), topi.tolist()):
            piece = tokenizer.decode([tok_id])
            # embedding = E_use[tok_id].detach().cpu().numpy()
            if not ( piece[0].isspace()):
                continue
            candidates.append((piece, tok_id, s))
            if len(candidates) >= return_k:
                break

        input_tokens = enc.input_ids.cpu().numpy().flatten().tolist()
        node_id = "-".join(map(str, input_tokens))
        input_node = (text, node_id)
        return input_node, candidates

    terms = set()

    layer = 0
    related = top_related_tokens(query, layer_index=layer, topk=100, return_k=20,
                                pool="mean",  remove_pcs=10)
    for item in related:
        print(item)

    return related

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})


@app.route("/api/data", methods=["GET"])
def get_data():
    value = request.args.get("value")

    print(f"[api/data] Getting related concepts for: {value}")

    input_node, related = getRelatedConcepts(value)

    nodes = []
    edges = []

    nodes.append({
        "id": str(input_node[1]),
        "label": input_node[0],
        "type": "Node"
    })

    for item in related:
        nodes.append({
            "id": str(item[1]),
            "label": item[0],
            "type": ""
        })
        edges.append({
            "source": str(input_node[1]),
            "target": str(item[1]),
            "weight": item[2],
        })

    data = {
        "nodes": nodes,
        "edges": edges
    }
    
    return jsonify({"success": True, "data": data}), 200

if __name__ == "__main__":
    global model
    global tokenizer

    print("[server.py] Initializing model...")

    startTime = time.time()
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(device)
    print(torch.version.cuda)
    print(torch.__version__)

    # --- Load a small model ---
    # MODEL_NAME =  "mistralai/Mistral-7B-v0.1"
    # MODEL_NAME =  "TinyLlama/TinyLlama_v1.1"
    # MODEL_NAME = "distilbert/distilgpt2"
    # MODEL_NAME = "deepseek-ai/DeepSeek-R1-Distill-Llama-70B"
    MODEL_NAME =  "gpt2"


    QUANTIZE = False

    if QUANTIZE:    
        tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME, use_fast=True)
        bnb = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                                bnb_4bit_compute_dtype=torch.float16, bnb_4bit_use_double_quant=True)

        model = AutoModelForCausalLM.from_pretrained(
            MODEL_NAME, 
            quantization_config=bnb, 
            device_map="auto", 
            torch_dtype=torch.float16, 
            output_hidden_states=True).to(device).eval()

    else:
        tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME, use_fast=True)
        model = AutoModelForCausalLM.from_pretrained(
            MODEL_NAME, 
            output_hidden_states=True).to(device).eval()


    if MODEL_NAME == "gpt2":
        tokenizer.pad_token = tokenizer.eos_token

    vocab = tokenizer.get_vocab()              # token -> id (dict)i
    print ("vocabulary len", len(vocab),)
    endTime = time.time()
    print(f"Time taken to initialize model: {endTime - startTime:.2f} seconds")

    # run server
    app.run(host="127.0.0.1", port=5050, debug=True)