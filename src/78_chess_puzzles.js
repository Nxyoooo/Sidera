// Automatisch erzeugt von tools/pack_puzzles.js – 1552 geprüfte Schachrätsel
// (aus Engine-Partien mit eindeutiger Lösung: Matt in 1–3 und Materialgewinn). Format: FEN|Züge (UCI)|Typ
const CHESS_PUZZLES = `8/1kp4R/1r5p/p2BPp1P/8/8/1PP1NP1P/2K5 b - -|b7b8 h7h8 b8a7 h8a8|m2
8/8/2R1nk2/2p2P1p/3rK3/8/2P5/8 w - -|e4e3 f6f5|t
4Q3/pp4k1/5p2/2P4p/4p2r/2P1P1NP/P4P2/R1B2K2 b - -|g7h6 e8h8 h6g6 h8g8 g6h6 g3f5|m3
r3kbnr/ppp2ppp/3p1q2/3Pp3/3n4/3PB3/PPP2PPP/RN1QKB1R w KQkq -|d1g4 d4c2|t
4kb1R/1rp5/p6p/2pPB3/7p/4P3/PPP3P1/5RK1 b - -|b7b6 h8f8 e8d7 f1f7|m2
8/1p3pP1/p4R2/P7/3p3P/1P6/1k4q1/R1Q1K3 b - -|b2b3 f6b6|m1
r1b3k1/p4rpp/1p1N1n2/2p1pp2/2QP4/8/PPP2PPP/3RKB1R b K -|f6g4 c4f7 g8h8 f7e8|m2
6kr/R6p/6p1/2NB4/1p1Pp3/4P1P1/P2K3P/R7 b - -|g8f8 c5e6 f8e8 d5c6|m2
3rk3/ppp2pR1/2p5/8/P1r1PP2/8/5P2/4K3 w - -|g7g2 c4e4 e1f1 d8d1|m2
2b1k2r/1p3ppp/4p3/1Q1pP3/2pP4/P5R1/2q2P1P/5K2 b - -|e8f8 b5c5 f8e8 c5c8|t
r5k1/1p3p2/4N2p/p7/P7/5q2/2r2P1P/1R4K1 w - -|h2h3 f3f2 g1h1 f2g2|m2
2k4r/1pp3pp/p3p3/4np2/1q3K2/8/P2r2PP/5B1R w - -|f1c4 b4c4 f4e5 c4e4|m2
1k3r2/1p1R1pp1/5n1p/4N3/7P/1Q6/PPP2PP1/5RK1 b - -|b7b6 b3b6 b8a8 d7a7|m2
4Q3/3R1p1k/5b2/6p1/1P1P2P1/8/P4PP1/6K1 b - -|f6g7 e8f7 h7h8 f7g7|m2
r4r1k/ppp4p/1Q6/5pp1/8/2P1P1P1/1P3K1q/8 w - -|f2f1 a7b6 c3c4 a8a1|m2
1r4k1/1p3ppp/pp1p4/3P4/4P3/P3q2P/6B1/2r4K w - -|h1h2 e3f4|m1
r1b1kb1r/ppp2ppp/2npp3/8/3Pq3/3QP3/PPP1P1PP/RN1K1BNR b kq -|f8e7 d3e4|t
6kr/1pp3pp/8/p2P4/3P4/3K1r2/PP4q1/2R5 w - -|d3c4 g2b2 d5d6 c7c6 d6d7 b2b4|m3
r3k3/pp3p1P/8/8/2p5/4B2P/PPq1KPb1/R4r2 w q -|e3d2 c2d3|m1
8/2R5/R6k/5p1r/P6p/7P/1P3P2/6KB b - -|h6g5 c7c4 h5h6 f2f4 g5h5 h1f3|m3
7Q/3K1P2/1k6/8/8/3B4/p7/8 b - -|a2a1q h8b8 b6a5 b8b5|m2
1r2k3/3b4/4pp2/8/5Q2/1PN5/P5PP/4RRK1 b - -|b8d8 f4f6 d8c8 f6f8|m2
5rk1/2p2pp1/p2p4/8/3qPB2/5P2/4K1PP/7r w - -|f4e3 d4d1 e2f2 d1e1|m2
8/pkQ5/2R5/1p3p2/1P1Pr3/8/5PPP/3K3R b - -|b7a8 c7c8|m1
2Q5/kp5R/3p3p/1p1P2p1/1P5P/8/P4PP1/5K1R b - h3|a7a6 c8b7|m1
rk6/p4p1p/8/8/3n1Kp1/8/7q/8 w - -|f4g4 a7a5 g4g5 a8a6 g5g4 a6g6|m3
4k3/p3r1b1/5p1r/5Q2/1BN1p1P1/4P3/PP6/R5K1 b - -|e7c7 f5e6 e8d8 a1d1 c7d7 e6d7|m3
4Q3/prN1n1pp/5k1n/4Pp2/8/7P/P1P2PP1/R1R3K1 b - -|f6g5 c7e6 g5h4 g2g3 h4h3 e8h5|m3
rn1qk2r/pppbbppp/4p2n/3pP1B1/8/2NP1N1P/PPP2PP1/R2QKB1R w KQkq -|c3e2 e7g5 f3g5 d8g5|t
r2k3r/pp2Q1bp/2p1pnp1/5N2/3P4/4P3/PP3PPP/R1B2RK1 b - -|d8c8 f5d6 c8b8 e7b7|m2
2k5/2p5/3qp3/Q5P1/1R1Pb2r/5p2/1P3P2/6K1 w - -|b4a4 d6h2 g1f1 h2h1|m2
8/p5kp/2p5/PP3Rp1/8/2Kr4/1P6/3q4 w - -|c3c4 d1b3 c4c5 b3b5|m2
1r1r3k/1BQb4/4p3/4P1R1/2P2p2/8/P4P1P/1K1R4 b - -|b8c8 d1g1 c8b8 g5h5|m2
4kbr1/2p2pp1/p7/2PP1n2/8/1P2qP2/P5PP/R1R3K1 w - -|g1h1 f5g3 h2g3 g8h8|m2
5rk1/p1pr2p1/P3p2p/1pq1B3/R1P2P2/4P3/5Q1P/5RK1 w - -|e5a1 b5a4|t
1r4kr/pQ4pp/2n5/4p3/4P3/3P4/PBP2qPP/R2K1B1R w - -|a2a3 b8b7|t
r1bk2r1/ppp2p2/5b2/nB2p1pK/5P1P/8/P7/8 w - -|b5d7 c8d7 f4f5 d7f5 h5h6 g8h8|m3
8/6p1/8/4Q1k1/2P5/5P2/1r5P/2R2K2 b - -|g5h4 e5f5 b2f2 f1f2 g7g6 f5g4|m3
r7/pp4kr/8/3p1b2/6n1/6P1/P1P2PP1/5K2 w - -|c2c3 a8e8 c3c4 h7h1|m2
rn3b2/1p3pp1/4k3/3p4/1p4q1/5N2/PPP1Pr2/R2K1B2 w - -|f3g1 f2f1 d1d2 g4d4|m2
2rk2r1/1pp3pp/p1n5/2q1PpP1/3p1P2/3Pn2P/PP2BR2/R1K5 w - -|c1d2 c5b4 d2c1 b4e1 e2d1 e1d1|m3
r1qk4/ppp5/6p1/4P3/1P6/1bP2P2/r6P/4R1K1 w - -|b4b5 c8h3 e1e2 a2e2 b5b6 h3g2|m3
rk6/ppp2p2/8/4n3/8/P1B2b1P/r4K2/8 w - -|f2f1 f3g2 f1e1 e5d3 e1d1 g2f3|m3
r2qkb1r/ppp1pppp/5n2/3p4/8/N7/PPbPPPPP/R1BQKB1R w KQkq -|d2d3 c2d1|t
b6R/p6k/6q1/2pP2p1/2P2p1p/7P/PPQ2PP1/6K1 b - -|h7h8 c2g6|t
r4rk1/ppp2ppp/2npb3/7P/3pP3/P2P1q2/1PQP1P1b/R1B1KR2 w - -|a1b1 e6g4 h5h6 f3e2|m2
2B1k3/3R1p1p/pp3R2/4p3/8/P1P5/2P4P/1K6 b - -|h7h6 f6f7 a6a5 f7h7 e8f8 d7d8|m3
rr4k1/p4p2/p3p2P/2pP4/8/PP3b1P/3q4/7K w - -|h1g1 d2g2|m1
8/1pp5/4pkQ1/1P1pN3/2nP1b2/8/2P2P1P/3R2K1 b - -|f6e7 g6f7 e7d8 f7f8|m2
8/1kbN4/5pRp/2Q2B2/8/3PpP2/PP6/5K2 b - -|h6h5 f5e4 b7c8 g6g8 c8d7 e4f5|m3
2b3kr/p1p2ppp/p2p4/3P4/3P3P/4K3/Pr3PP1/2q2B1R w - -|e3e4 b2f2 g2g4 c1d2 g4g5 c8f5|m3
r1b1kb1r/pp2pppp/2pq1n2/1B1p4/1n1P1B2/2N1PN2/PPP2PPP/R2QK2R b KQkq -|f6h5 f4d6|t
r4b1r/p1kRp1pp/1p6/1B2Pp2/N7/8/PPP3PP/2K4R b - -|c7b8 h1d1 b8c8 d7d8 c8b7 d1d7|m3
r1bqkb1r/ppp2ppp/2n1p1n1/3p2B1/4P3/3P1N2/PPPN1PPP/R2QKB1R b KQkq -|c6e5 g5d8|t
4rrk1/pbp2ppp/p7/3p4/1b6/4Pq1P/PPP2P2/2RR1K2 w - -|a2a3 e8e3 f1g1 d5d4 a3a4 f3g2|m3
r7/ppp1k2p/4p3/8/2P5/P2q1N2/1P3P1P/1R2KB1r w - -|f3d2 a8d8 b1d1 h1f1 d2f1 d3d1|m3
6k1/1p4r1/p2p1N2/4p1BQ/3qPP2/3P4/5P2/3R1RK1 b - -|g8f8 h5e8|m1
6k1/p4pp1/2p5/4b2p/PP6/8/2P2r2/RR2K3 b - -|e5b8 e1f2|t
3rr1k1/1Rp2p2/7p/4p1P1/2q3P1/8/K7/8 w - -|a2b2 d8d2 b2a3 d2a2|m2
2k5/8/p6p/2pR4/8/4b3/Kr6/1r6 w - -|a2a3 e3d4 d5d8 c8d8 a3a4 b2a2|m3
rn3b1r/ppp1kNpp/4qn2/3p4/8/2NBPQ2/PPPP1PbP/R1B1K2R w KQ -|h1f1 g2f3|t
4kBr1/5p2/7p/4pp2/7P/1P2n1Pq/P4P1K/2r5 w - -|h2h3 c1h1|m1
r3k1nQ/pppb1p1p/8/2b5/2q5/8/PP2PPPP/R1B1KB1R b KQq -|c5b4 c1d2|t
1rb1k3/pppn1r2/7B/3Pp1NQ/8/3P4/PPP3PP/R5KR b - -|e8e7 h5f7 e7d8 g5e6|m2
1N2k2r/2pn1ppp/Bp2pq2/5b2/3PpB2/2b1P3/PP1Q1PPP/2R1K2R b Kk -|c3a5 b2b4|t
r7/p7/p2k1p2/6r1/K7/4P3/b1q5/8 w - -|a4a3 c2b3|m1
1k6/p6p/7p/8/P7/6P1/1r4rP/2R2K1R b - -|b2b3 f1g2|t
r5r1/1Q2bkpR/p7/6P1/1p6/5R2/2P1N1P1/1K3B2 b - -|f7g6 b7e4 g6g5 e4f5|m2
8/3r1p2/1R1P4/2Q3pp/P1kB3P/6P1/1P3P2/4R1K1 b - -|c4d3 c5c3|m1
6k1/4rbp1/p7/2p5/2r1p2P/P3P1P1/5P2/R1K2R2 w - -|c1b1 e7b7 b1a2 c4b4|m2
3r2k1/5ppp/8/p1b5/5PP1/7P/PP2r3/R1B4K w - -|c1d2 d8d2 f4f5 e2h2|m2
4r1k1/1pp2rpp/5n2/p7/3P2b1/P4N2/3R1PPP/2q2K1R w - -|d2d1 c1d1 f3e1 e8e1|m2
r3r3/p1p2kp1/8/3q4/1pbpR3/6N1/PPQ3PP/R1B4K w - -|g3h5 e8e4|t
3r2k1/ppp2p2/6p1/4r2p/3N2b1/P1Q3P1/1PPRB2q/4K3 w - -|e1f1 g4h3 f1e1 h2g1|m2
6k1/p5pp/p3p3/2p3N1/6P1/1r5P/1r3P2/1b2K3 w - -|g5e6 b3h3 e1f1 b1e4 e6d8 h3h1|m3
r2qkb1r/pppbpppp/2n5/1B6/4n3/2Q5/PPPP1PPP/RNB1K1NR w KQkq -|f2f3 e4c3|t
r2qkb1r/ppp1nppp/2np4/4p3/4P1b1/2NB1N2/PPPP1PPP/R1BQ1K1R w kq -|f3g1 g4d1|t
4Q2k/1r6/4p3/4P1R1/2P2p2/8/P4P1P/2KR4 b - -|h8h7 e8h5|m1
4r1k1/pQp2ppp/8/3pq3/2n5/7N/PPP2PPP/R1K4R w - -|c1d1 e5e2 d1c1 e2e1 h1e1 e8e1|m3
8/1kp1r2r/2P4P/4P3/Q4Pp1/P7/1P4P1/2RR2K1 b - -|b7b6 d1d5 e7e8 d5b5|m2
r2k1b1r/p4ppp/3pq3/8/1NP2P2/6K1/PPP3QP/R1B5 b - -|e6e8 g2a8|t
4r1k1/2p2ppp/1p1b4/1P2p3/2P4P/3n2P1/5P2/4qBK1 w - -|g1h2 e1f1 c4c5 d3e1 c5c6 e1f3|m3
7Q/p1p5/1b4p1/6k1/q1Bp4/P6P/1PPK1P1P/6RR b - -|g5f5 h8f8 f5e5 g1e1|m2
r1b5/pppk2pr/2n5/1B1p3p/3P3P/1P3Q2/P1P3P1/R5KR b - -|d7e6 a1e1 c6e5 e1e5 e6d6 f3d5|m3
4rrk1/ppp2pp1/7p/3pn3/8/P3PNP1/1P1B1P2/R5KR w - -|b2b4 e5f3 g1g2 f3d2|t
k1B4r/p1Q1b1pp/4pp1n/2pp4/1p1P2P1/4P3/PPP2P1P/R1B2RK1 b - -|h8c8 c7c8|m1
r4rk1/1pp2ppp/8/8/p1K4R/1q4P1/7P/8 w - -|c4c5 f8d8 h4h5 a8a5|m2
3r2k1/pp3pp1/3p3p/P2P4/1b1P4/7P/1P1qK1P1/1R4R1 w - -|e2f1 d8e8 g1h1 e8e1 b1e1 d2e1|m3
2r1r2k/p1p5/7Q/4P3/3Pb1N1/2P4P/PP3PP1/R5K1 b - -|e4h7 h6f6 h8g8 g4h6|m2
4r1k1/ppp3pp/8/3p1p1K/8/6PP/P1Pq2P1/R1R5 w - -|c1d1 d2h6|m1
r5k1/p1p2ppp/Q3pb2/3p4/3PrP2/8/6P1/4q1K1 w - -|a6f1 f6d4 g1h2 e1h4|m2
1Q4nk/1p6/p4Npp/1p2P3/3P2b1/2P4P/P1P3P1/4RRK1 b - -|g4c8 b8c8 h8g7 c8g8|m2
3k4/2R3pp/N6P/4P3/1Pp2Pq1/2P5/3r2P1/6K1 w - -|c7g7 d2g2 g1f1 g4e2|m2
2r3k1/p4ppp/1p2p3/2Bn4/1P5P/P7/1K1q1P2/8 w - -|b2b1 d5c3 b1a1 d2a2|m2
3r4/5kpp/pR6/8/P2np3/B4q2/2P5/4K3 w - -|e1d2 d4b3 d2e1 d8d1|m2
1r1q2k1/1pp2rp1/3bQ3/p6p/2B1P3/P5P1/1P1P1P1P/n1B2RK1 b - -|g8h7 e6f7|t
4r1k1/pp5p/3pp3/6p1/3PP3/3N2bP/1r2q3/5K1R w - -|f1g1 e2g2|m1
2kr4/6bp/Q4p2/1pB1p3/8/P7/2P1KPPP/1R6 b - -|c8c7 a6b6 c7c8 b6c6 c8b8 b1b5|m3
r2qkb1r/ppp2ppp/3p1n2/3Pp3/2B1P1b1/2N2Q2/PPPB1PPP/R3K2R w KQkq -|b2b3 g4f3|t
8/pRk5/8/2BQ3p/1p3P2/7P/PPP2PP1/6K1 b - -|c7c8 d5d7|m1
2r4r/p3k1pp/1p6/2PQ4/4N3/2P5/PP4Pb/R3KR2 b Q -|g7g5 f1f7 e7e8 d5d7|m2
r6r/3Q3k/5R2/8/8/8/1P3P2/6K1 b - -|h7g8 d7f7|m1
1r5k/1pR4N/p1nP1p2/3p3P/3P2B1/2N5/1P3PP1/1R4K1 b - -|f6f5 h7f6 c6e7 c7e7 b8a8 e7h7|m3
2r4k/1p5p/8/p1bp4/8/4n3/PPP4r/R1K2R2 w - -|f1e1 h2c2 c1b1 c5d4 a2a3 c2b2|m3
1r6/2p4p/p6p/P3p3/2pk1p2/2b2P1P/1NP2P2/3K4 w - -|b2a4 b8b1 d1e2 b1e1|m2
8/5p1p/7P/1p4k1/4b3/8/5r2/2K5 w - -|c1d1 g5f4 d1c1 f4e3 c1d1 f2f1|m3
7r/6kp/p7/2p2p2/P7/4r3/1P1p1n1P/RK3q2 w - -|b1a2 f1c4 a2b1 e3e1|m2
8/1p6/p6p/4k2P/3Rp3/7K/1r2r3/8 w - -|d4d7 e2h2 h3g4 b2g2|m2
1k6/p7/1p5p/8/3P3Q/5P2/PP3P1P/R1B2RK1 b - d3|b8c8 h4e7 c8b8 c1f4 b8a8 e7e4|m3
r5k1/1p2n3/8/1Pp3pp/2npp3/7P/1KP5/2r5 w - -|b2c1 a8a1|m1
5k2/6Q1/5B2/8/3P4/2K5/8/8 b - -|f8e8 g7e7|m1
2r2r1k/p1p2ppp/4p3/1P6/3Pn3/8/P1PKP1PP/2R2B1R w - -|d2d3 e4f2 d3d2 f2h1|t
4K3/6r1/8/5k2/8/4b3/8/8 w - -|e8d8 f5e6 d8c8 e3f4 c8d8 g7g8|m3
2r4k/2R5/4p2p/p1P2p2/2b5/PPB5/K1P2PP1/2r5 b - -|h8g8 c7c8|t
8/8/p5R1/2pp1k2/3n3p/P6P/2r3PK/8 w - -|g6a6 d4f3 h2h1 c2c1|m2
4Q2k/6p1/R4p2/1p1p4/3P4/p2P4/2r2PPP/1R4K1 b - -|h8h7 e8h5 h7g8 a6a8 c2c8 a8c8|m3
r1bqr1k1/1pp4p/pn2pP2/8/3Pp1Q1/P1B5/1PP1KPPP/3R1B1R b - -|g8f8 g4g7|m1
8/R7/3R4/6p1/3Pp1P1/1k2P3/4K3/8 b - -|b3c4 a7b7 c4c3 d6c6|m2
r7/8/8/k2P1p2/7R/pR1KP2P/P4P2/8 b - -|a8h8 h4h8 a5a6 h8a8|m2
2N5/p4p2/1p5p/4k3/B3R1p1/3K4/PP4PP/5R2 b - -|e5d5 f1f5|m1
7r/ppN3Qp/2k5/3p1p2/1B6/3PP1b1/PP4P1/2R2K1R b - -|c6b6 g7d4|m1
r2r2k1/1p4pp/p4pb1/2p1n3/4P3/P1P2q2/2P2P2/1R4KR w - -|b1c1 g6e4 g1f1 d8d1 c1d1 f3d1|m3
3rk3/8/1R3Q2/8/8/P7/2P2PP1/4R1K1 b - -|e8d7 f6c6|m1
2k3r1/ppp5/4b3/8/5q2/2R2P1P/PP3P2/6KR w - -|g1f1 f4d2 c3c7 c8c7 f3f4 e6c4|m3
r1q2b2/pppk3p/4Qp2/3P2p1/3P4/2N3P1/PP3P1P/3RR1K1 b - -|d7d8 e6e8|m1
1r3rk1/1pqb1pp1/pB2p2p/2ppP2P/5P2/3P1N2/PP2K1P1/4QB1R b - -|f8c8 b6c7|t
6k1/1R6/7p/1P3pp1/2P1nN2/8/4R1PP/6K1 b - -|g5f4 e2a2 e4d6 a2a8 d6c8 a8c8|m3
8/p1p5/3kp2p/8/8/2r5/6K1/1r6 w - -|g2f2 b1b2 f2e1 c3c1|m2
4r3/1k6/7r/7R/4P1P1/3P4/P4K1P/8 b - -|e8b8 h5h6|t
r6k/pp3p2/2p2Q1p/4p3/6R1/2PP4/PP1K1P1P/8 b - -|h8h7 f6g7|m1
r1bqk2r/ppp2ppp/2n1p3/3pP3/1b1P1B2/2P2N2/P1P2PPP/RQ2KB1R b KQkq -|h7h5 c3b4|t
7k/7p/5br1/2P5/8/1Q1N2P1/PPP3PP/2KRR3 b - -|g6h6 e1e8 h8g7 e8g8|m2
8/k1r5/8/1Qp5/2P3Rp/2P4P/PP2R3/6K1 b - -|c7e7 e2e7 a7a8 b5b7|m2
3r2k1/p5pp/8/p7/4PrqP/2P5/4K2R/8 w - -|e2e3 g4f3|m1
8/1p4p1/pN1p2kp/3P4/6Q1/8/PPP2PPP/2K2B1R b - -|g6h7 f1d3 g7g6 g4g6 h7h8 g6h7|m3
5b1r/1Qk2pp1/2B2n2/7p/3PP3/8/P4PPP/R4RK1 b - -|c7d8 e4e5 f8d6 e5d6 h8g8 b7a8|m3
1r4k1/1p1Q1p2/5Pp1/1Pp5/2P5/3B4/1PP3RP/6K1 b - -|b7b6 g2g6 g8f8 d7e7|m2
r1bqkb1r/pppn1ppp/3p4/3Np1B1/3Pn3/5N2/PPP2PPP/R2QKB1R b KQkq -|a7a6 g5d8|t
4k3/p2r2pp/2B5/B7/3PbQP1/8/2P2P1P/4R1K1 b - -|e8e7 e1e4|m1
rk3b1r/pp2p2p/q3N1p1/2pQ1p2/2NP4/8/PPP2PPP/R1B3KR b - -|a6a5 c4a5 b8c8 d5b7|m2
3rkb2/1pp2qp1/p1n2p2/3R2BQ/2PpP2p/8/1PP2PPP/5RK1 w - -|d5f5 f7h5|t
r4r2/pppbkp2/7Q/3Np3/3p4/8/PPP2PPP/R3KB1R b KQ -|e7e8 h6f6 a8b8 f6e7|m2
5k2/1ppn1rpp/8/p7/P2P2b1/5P2/4r1PP/3qNK1R w - -|f1g1 d1e1|m1
6kr/1p5p/p4p2/6P1/4p3/4P1KP/4r1P1/5q2 w - -|g5f6 e2g2 g3h4 f1f6 h4h5 f6g5|m3
6Q1/p2r1p2/3pb1k1/2pp1pNp/1B1P4/K7/4BPPP/3R3R b - -|g6f6 g5h7 f6e7 g8f8|m2
r3k2r/pbp1np2/6p1/1p1qb3/8/PP1P4/5PP1/1RB3K1 w q -|g1f1 d5d3 f1e1 h8h1|m2
8/prpR3R/5p2/1p2k3/5P2/4K1P1/PPP5/8 b - f3|e5e6 g3g4 f6f5 g4g5 a7a6 h7e7|m3
3r2k1/1R3ppp/8/8/2b4P/6P1/8/q4BK1 w - -|b7e7 a1f1 g1h2 d8d2 e7e2 d2e2|m3
1k1r3r/1p3pp1/p6p/P7/5n1P/6p1/5bK1/R7 w - -|g2f1 d8d2 h4h5 g3g2|m2
N5k1/pp2r1pp/2q5/2p1n3/2P2pb1/3P1P2/P1P1QPKP/R4R2 w - -|e2d2 g4f3 g2h3 c6h6|m2
8/7R/6pp/5Pp1/1Q5k/2P4P/P1P5/3R1K2 b - -|h4g3 b4g4 g3h2 g4g2|m2
r3k2r/pp3p1p/1pn2p1b/4pb2/3P4/2P2P2/PP2N1PP/R1B1KB1R b KQkq -|f5c8 c1h6|t
1r5r/1p1R3p/4k2p/1Bb1p3/4P3/8/6PP/5K1R w - -|b5c4 e6d7|t
5rk1/1p3rpp/p7/P1P1p3/6P1/4B2P/1P2n2K/3n4 w - -|e3d2 f7f2 h2h1 f2f1 h1g2 f8f2|m3
6kr/p1p2ppp/4b3/2q4P/8/P3K1P1/1PP2r2/1RR5 w - -|e3e4 e6f5|m1
8/1p1Bk3/p2Rpp2/2B1n3/4P3/2P5/P1P2PPr/2KR4 b - -|e5d7 d6d7 e7e8 d7e7 e8f8 d1d8|m3
8/8/8/P7/4K3/6Qp/4k2P/8 b - -|e2d1 e4d3 d1c1 g3b8 c1d1 b8b1|m3
4k3/pp5p/2p3p1/6P1/3bP3/1B6/PPPr1r1P/1RR3K1 w - -|c2c3 f2g2 g1f1 g2g1|m2
4k2r/5p2/p6p/2b1p3/2p5/PP3q1P/2P5/RR1K4 w k -|d1c1 c4c3 a3a4 c5e3|m2
3r1r1k/1p3p2/p2p4/8/1b1pP3/1P6/2P2PQ1/3R1K2 b - -|b4c3 d1d3 c3d2 d3h3 d2h6 h3h6|m3
8/N1P2R2/R7/5p1k/5PPp/PP5P/P1K5/5n2 b - g3|h4g3 f7h7|m1
8/8/4k3/8/8/2p1K1B1/8/8 b - -|c3c2 e3d2 c2c1q d2c1|t
5bkr/p5p1/2Q4p/2p5/4P3/5N2/1nP2PPP/2K2B1R b - -|h6h5 c6e6 g8h7 f3g5|m2
8/8/8/3r4/4k3/8/2r5/4K3 w - -|e1f1 d5d1|m1
8/7k/8/4Q2p/5p2/3K1B1P/8/4R3 b - -|h5h4 e1g1 h7h6 e5g7|m2
6rk/8/2Q3pp/4N3/5p2/1PP4P/PB3P1P/R2R2K1 b - -|g8g7 d1d8 h8h7 c6e8 g7g8 e8g8|m3
6k1/pbp3pp/p6r/3p2p1/1Pn5/1NP3qP/1P6/1RR4K w - -|b3d4 h6h3|m1
5k1r/pp1n1p1p/5n1p/3p4/3b4/1P1P4/2P1KPPP/2q2B1R w - -|e2f3 d7e5 f3g3 c1g5 g3h3 g5g4|m3
1rbqr1k1/pppn1ppp/2n1p3/3pP1b1/3P1B2/2NQ4/PPPN1PPP/1K1R1B1R w - -|b2b3 g5f4|t
r6k/pp5p/5p2/1q1P1Np1/3Q4/P4R2/6PP/R5K1 b - -|b5a5 d4f6 h8g8 f6g7|m2
6kr/2Bn1ppp/5n2/r2p4/1b1q4/3P1K2/1P2BPPP/1RR5 w - -|c7a5 d4g4 f3e3 d5d4|m2
3r4/B1k1b1pp/3p4/2pNp3/4P3/3Q4/PPP2PP1/3R2K1 b - -|c7b7 d3b5 b7a8 b5a6 d8c8 d5b6|m3
3rr1k1/p1p3p1/3bB3/3P2p1/1p1P4/3Q4/P6P/3R2KR b - -|g8f8 d3f5 f8e7 f5f7|m2
2r5/8/1k6/8/2B3P1/2K5/1P6/8 w - -|c3d2 c8c4|t
r5k1/1p4pp/p4p2/2p1n3/4b3/P1P2qK1/2P2P2/7R w - -|g3h2 f3g2|m1
8/5R1p/k4b2/p2B1Pp1/P1P1P3/3K3P/8/8 b - -|f6e5 c4c5 e5c7 f7c7 h7h6 d5c4|m3
2r2rk1/p7/4b2p/4P1p1/P5P1/5K2/2PR2nP/6q1 w - -|f3e2 g1f1|m1
3q1rk1/p3n2p/4p1p1/2p3P1/2Pb4/5B2/Pr3P1P/R2Q1KNR w - -|a2a3 b2f2 f1e1 d8a5 d1d2 a5d2|m3
5rk1/p1nn2pp/8/2P1P3/1r1p4/4q2P/P3P1P1/2RK1B1R w - -|a2a3 b4b2 c1c2 b2b1 c2c1 e3c1|m3
8/1pp1k1r1/2n3p1/5R2/p2PP2P/8/P5P1/2KR4 w - -|c1d2 g6f5|t
7Q/p4pp1/2p4p/6kP/4p3/2B1P3/Pr3PP1/3R1K2 b - -|b2b7 h8g7 g5f5 g2g4 f5e6 g7f6|m3
2k1r1q1/2p4p/8/2p5/3p1P1P/3P4/r7/2R1B1K1 w - -|e1g3 g8g3 g1f1 g3f2|m2
5r2/pp3k1p/5p2/P3pP2/6P1/2r1K2P/5P2/8 w - -|e3e4 f8d8 a5a6 d8d4|m2
8/8/2Q5/3K4/1k6/7P/5P2/8 b - -|b4a5 c6b7 a5a4 d5c4 a4a5 b7a7|m3
8/2Q1P1p1/k6p/4rP2/4P3/8/1P4PP/R5K1 b - -|a6b5 a1a5 b5b4 c7c3|m2
r1k3r1/p4Rpp/2p5/4p3/6Q1/P1q1P2P/2P3P1/1R4K1 b - -|c8d8 g4d7|m1
5b2/Q3kp1p/2p5/8/8/5N1b/P1PP1PPP/2BQK2R b K -|h3d7 d1e2 e7d8 a7b6 d8c8 e2a6|m3
r3kb1r/pppq1pp1/1n1p4/4p1Pp/2QP4/2BPP2P/PP2NP2/R4RK1 w kq -|a1b1 b6c4|t
r1k2Q2/5p2/p1p4p/1pP5/1P6/3P1N2/P4PPP/5RK1 b - -|c8b7 f8f7 b7b8 f1e1 a8a7 e1e8|m3
4kb1r/7p/8/p3Q3/1p1Np3/3N3P/PPP2PP1/5RK1 b - -|e8f7 e5e6 f7g7 d4f5|m2
r4rk1/5pp1/4p2p/3p4/1R1PpP2/2P1P2P/2bB2P1/2R3K1 b - -|f8c8 c1c2|t
1r2kbr1/1pQ3p1/1p1p1p1p/1P1Pp3/P3N1P1/8/2P2RP1/2R3K1 b - -|b8a8 f2f6 a8b8 f6e6 f8e7 c7e7|m3
1Q4r1/1p3kp1/1p3R1p/1P1Pp3/r5P1/8/2P3P1/2R3K1 b - -|f7e7 b8d6 e7e8 f6e6 e8f7 d6e7|m3
6k1/pp5p/2p2pp1/P7/r4B2/3P2P1/RPq4r/1K4R1 w - -|b1a1 c2b2|m1
1Q6/5B1p/5b2/2p2p2/6nk/4P1Q1/P4PPP/3RK2R b K -|h4g5 b8f4|m1
4r3/6p1/Rk6/3Rp2p/1N2P3/2PP3P/1P4P1/7K b - -|b6c7 a6c6 c7b8 d5b5 b8a8 c6a6|m3
r1b1k2r/pppp1ppp/2nbq3/3Pp3/8/P1P4P/1P1PNPP1/R1BQKB1R b KQkq -|c6a5 d5e6|t
5r1k/1p1b4/3BppQ1/p2n4/3P3N/8/P1P2PPP/R4RK1 b - -|d7a4 d6f8 b7b6 g6g7|m2
r4rk1/5p1p/b1P1p2p/4P2P/3n4/pP3NP1/P1q2P2/1K5R w - -|b1a1 c2b2|m1
r3kb1r/ppp1npp1/3p2q1/2n1p3/4P2P/3P1b2/PPPN1P1P/RQ2R1K1 w kq -|g1f1 g6g2|m1
6r1/1R4bp/4k3/8/P1P1p3/7P/2P2PP1/6K1 b - -|g8f8 b7g7|t
8/8/6p1/3k4/p4P2/4n1KP/P1N5/8 b - -|g6g5 c2e3|t
r3k2r/Rpp4p/5p2/4p3/5qK1/1P1p2NP/3b2P1/5B1R w kq -|g4h5 f4g5|m1
1r5k/1pp5/8/2b4p/2B1P2P/p2P2P1/6K1/6q1 w - -|g2h3 g1h1|m1
2k5/p5Rr/1N4pp/8/3Pp3/1Q2P3/P1PB2PP/6K1 b - -|c8b8 b3g8|m1
r2qkb1r/ppp1nppp/3p4/3Pp3/2NP2b1/6N1/PP2KPPP/R1BQ1B1R w kq -|e2e1 g4d1|t
r1b2rk1/ppp2ppp/2n5/3Bp3/P2Pp2b/4P3/1PPQ1R2/1RB1K2q w - -|e1e2 c8g4 f2f3 g4f3|m2
1kQ2b2/7p/4B1np/1P6/3P4/8/PP2rPPP/R4RK1 b - -|b8a7 c8c7 a7a8 e6d5|m2
5rk1/pbp2ppp/p2b4/3p4/5P2/P2Rr1q1/1PP4K/2R5 w - -|h2h1 d5d4|m1
r1b1r1k1/3n1ppp/p1N1pq2/Q2p4/2pPnP2/B3P3/P1P3PP/R4RK1 w - -|c6e7 g8h8|t
2r3kr/p1pR3p/2P1p3/6P1/4QP2/1P6/P4P2/7K b - -|c8e8 e4e5 e8e7 d7e7 g8f8 e5g7|m3
8/8/8/8/4K3/5Q2/8/6k1 b - -|g1h2 f3g4 h2h1 e4f3 h1h2 g4g2|m3
8/1R5k/6p1/5r2/P3Q3/5P1P/P1P1R3/7K b - -|h7h6 e2g2 g6g5 e4f5 h6h5 b7h7|m3
r7/1pp1k1pp/p3p3/8/3r4/P1N3q1/8/2K1R3 w - -|e1h1 g3c3 c1b1 d4d2 a3a4 c3b2|m3
Q2k3r/1r4pp/1p1Pb3/8/5p2/4N3/PPR2PPP/2R3K1 b - -|d8d7 a8b7 d7d8 b7e7|m2
5k2/1p1b4/2p2R2/3p1pp1/3P4/2N2q2/1PPB3P/2K3QR b - -|f8g7 g1g5 g7h8 f6h6|m2
3rr1k1/1p2Qpp1/2p5/p7/P2RBR1p/4P2P/1PP3P1/6K1 b - -|f7f5 d4d8 e8d8 e7e6 g8f8 f4f5|m3
6k1/1pp2p1p/5np1/4r3/6P1/P6q/1P1r4/R1R4K w - -|h1g1 h3g2|m1
8/2p5/1p2Q2p/2r2pk1/1P6/3B3P/2P2P1P/1K6 b - b3|c5c3 e6f5 g5h4 f5g4|m2
3r1b1r/p4Qpp/8/3N4/3kPP2/1n4PB/qPK4P/7R b - -|f8c5 h1d1 b3d2 d1d2 d4c4 h3f1|m3
1k5r/B1p2pbp/Q4p2/6p1/6P1/2P4P/PPP3P1/4K2R b K -|b8a8 a7b6 a8b8 a6a7 b8c8 a7c7|m3
r1b2k1r/pppp1ppp/8/3P1n2/2B4q/2N5/PPP2PPK/1R1Q1R2 w - -|h2g1 h4c4|t
8/p5p1/3b4/3k2p1/6b1/pP6/7r/4K3 w - -|e1f1 a3a2 b3b4 a2a1q|m2
6kr/p1p2ppp/q3b3/8/5K1P/P5P1/1PPr4/1RR5 w - -|f4g5 a6c4 g5h5 c4b5|m2
3k3r/6p1/p6p/4p1b1/3q4/8/2P5/R2K4 w - -|d1e1 d4d2 e1f1 g5e3 c2c3 h8f8|m3
5rk1/1pp2p1p/r2bb3/4ppQ1/6P1/P2P3P/1P3P2/R1B3KR b - -|g8h8 g5f6 h8g8 c1h6 f8e8 f6g7|m3
5rk1/pR6/7p/3p4/3P2qP/8/1P6/6K1 w - -|g1h2 f8f2 h2h1 g4d1|m2
2Q4R/7k/3b4/8/8/P7/3r1PP1/R5K1 b - -|h7g6 c8e6 g6g7 h8g8 g7h7 e6g6|m3
r2qk2r/ppp2pp1/2n2p1p/3p4/1b1PP1b1/P1NB1N2/1PP2PPP/R2QK2R b KQkq -|c6e7 a3b4|t
8/Q3k3/7b/4p2p/7P/4P3/4B1K1/8 b - -|e7f6 e2c4 f6f5 a7d7 f5f6 d7f7|m3
8/4p1b1/Q2kr3/6pP/8/5K2/8/8 b - -|d6e5 a6a1|t
8/7R/p2Q4/6pk/4K3/8/P1r5/8 b - -|h5g4 d6d1 c2e2 d1e2 g4g3 e2f3|m3
r1k1r3/pN4p1/2p4p/2N2Q2/1pPP1B2/8/qP3PPP/5RK1 b - -|e8e6 f5e6|m1
1r2k1r1/ppp1n1p1/2n2pp1/3q4/3P2b1/2B1P3/PP1R1P1P/R5K1 w - -|b2b3 d5f3 d4d5 g4h3 d5d6 f3g2|m3
4k1rr/ppR5/3BP2p/3P2p1/3N4/P7/P1P3PP/R5K1 b - -|e8d8 c7b7 d8c8 b7b8|m2
Q1N4r/4k1p1/p4n2/2p2p1p/p3p3/5N1P/PPP2PP1/3RR1K1 b - -|e7e6 f3g5 e6e5 a8b8|m2
r3k2r/ppp1n1pp/2n1qp2/3P1b2/1Bp1pP2/2N1P3/PPP3PP/R2Q1RK1 b kq -|c6d4 d5e6|t
r2qk2r/ppp2ppp/2n2n2/1B1p4/1b1Pp1b1/4PN2/PPPN1PPP/R1BQK2R w KQkq -|f3g5 g4d1|t
6kr/1p4bp/5p2/p1p5/4r3/P5RP/4K1P1/2q5 w - -|e2f2 c1e1 f2f3 e1e2|m2
2k4r/pp4pp/8/8/1Pp2P2/4b1P1/P1K4P/q7 w - -|a2a3 a1c1|m1
6r1/R5p1/2p1N1kp/4B3/2P3P1/3P3P/5PK1/8 b - -|c6c5 e6f8 g6g5 f2f4 g5h4 f8g6|m3
2rk4/pp4Q1/2p4N/4p1p1/5p2/P7/1PP2PPP/2KR1B1R b - -|d8e8 g7f7|m1
1r2k3/4r3/2Q1P3/8/5RpP/4P1P1/PP3P2/5RK1 b - -|e7d7 c6d7|m1
r2qkb1r/pppb1ppp/2n1p3/3pP3/5Bn1/3P1N1P/PPPN1PP1/R2QKB1R b KQkq -|a8b8 h3g4|t
5k2/1p6/8/3q1p2/1p2b2Q/8/P4P1P/3RR1K1 b - -|d5a2 h4f6 f8g8 d1d8 g8h7 d8h8|m3
r3k3/3b1p2/3Qp3/p2p3p/8/2N5/PP4PP/4RRK1 b - -|a8c8 c3d5 c8b8 d6e7|m2
2kr4/ppp3B1/4p3/6p1/8/2Pp4/P1q5/R2K3R w - -|d1e1 c2e2|m1
4k1r1/2R3b1/p2Bp3/7p/3P3P/2P5/B4P2/3K2R1 b - -|a6a5 a2e6 e8d8 c7c8|m2
2r2br1/3kppp1/1B5p/3Q1P2/2PP4/8/P1P3KP/R4R2 b - -|d7e8 d5b5 c8c6 b5c6|m2
6k1/5p1R/8/r4r2/8/1P6/5P1P/2R3K1 w - -|g1f1 g8h7|t
2kr1b1r/pp3ppp/2n5/3ppb2/1q2n3/2N1PN2/PPPB1PPP/1R1QKB1R b K -|c8c7 c3b5 c7b8 d2b4|t
r3r3/ppp2kpp/1n6/3p4/1bPP3P/3P1q2/PP1B1P2/R3KBR1 w - -|f1e2 f3e2|m1
r3k2r/1b1p1pp1/1p5p/8/1P6/3B1p1P/2P2P2/R2K2NR w kq -|d1c1 a8a1|t
r4r2/pp1k1ppp/8/2pP4/P3n3/R1p5/2P1q1KP/7R w - -|g2h3 e2f3 h3h4 g7g5|m2
1r3k1r/1p3ppp/p2P1n2/5P2/1bP1bq2/8/PP4PP/R1Q1K2R w KQ -|e1e2 e4d3 e2d3 f4e4|m2
7k/8/3R2K1/5p1p/5P1P/6P1/8/8 b - -|h8g8 d6d8|m1
rq1r4/1pp4k/pn6/3PNB1p/8/1Q3N1P/PP3P1P/4R1RK b - -|h7h8 e5f7|m1
r1b1k2r/p1p1b3/2pqpnp1/5p2/4p3/8/PPPPQPP1/RNB2RK1 w kq -|f1d1 d6h2 g1f1 h2h1|m2
4R1r1/1P3p2/6k1/p5Qp/3P1K2/6p1/5P1P/8 b - -|g6h7 e8g8 f7f6 g5g6|m2
6k1/1pp2p2/6bp/p7/5P2/2R4K/PP1Pr3/R1B4q w - -|h3g4 e2g2 g4f3 h1h3|m2
r1b3k1/pp3p2/1q1p1r2/4p1Q1/4P1p1/P2R4/1P2BPPP/R5K1 b - -|g8f8 g5f6|t
5rkr/pp4bp/P7/4p3/2p1p3/8/1P1q1P2/R1R2K2 w - -|f2f3 f8f3 f1g1 d2f2 g1h1 f3h3|m3
2r5/1R6/p5k1/1p6/7p/P1B4P/2P2P2/6RK b - -|g6h6 c3d2 h6h5 b7h7|m2
r3k2r/pp2np2/2p3p1/5b2/3P2q1/2P1P3/PP3P1P/R1B2K2 w kq -|c1d2 f5d3 f1e1 g4e2|m2
1k2B3/pp5p/3p1p2/5P1N/4b3/4b2P/PPr4K/1R6 w - -|h2g3 c2g2 g3h4 e3g5|m2
k1r5/2pR4/4p1p1/4P3/4Q2p/8/PPP2PPP/1K6 b - -|a8b8 e4b4 b8a8 d7d3 a8a7 d3a3|m3
2rR3r/1pp1P1kp/p7/6p1/6Q1/6b1/PPP3PP/1K3B1R b - -|b7b6 g4g5 g7f7 f1c4|m2
3r2k1/pp3npp/2b1p3/8/2pB4/P6P/1Pq3P1/5RK1 w - -|d4f2 c2e4 a3a4 e4g2|m2
3r1r2/4kp2/3b1p2/2p1pQ1p/1p3P2/1P1P4/1BPP2PP/3R1K1R b - f3|e5f4 b2f6 e7e8 d1e1 d6e7 e1e7|m3
1R2r1k1/2P2p1p/5B2/p7/8/8/P1P1NPPP/4KR2 b - -|h7h5 b8e8 g8h7 e2f4 h7h6 e8h8|m3
4kbnr/p1p2ppp/4p3/8/P2P4/2N1Pq2/1Pb2P1P/R1B2RK1 w k -|c3b5 c2e4 b5c7 e8d7 c7a8 f3g4|m3
1R6/2p3pk/7p/8/4p3/2PpB1PP/1P1K1P2/5q2 w - -|b8b7 f1e2 d2c1 e2c2|m2
r3kb1r/pp2ppp1/2pP4/4P1n1/3P4/4PK2/PP4pq/R1BQ2R1 w kq -|f3g4 h2h4 g4f5 e7e6|m2
4k3/1pq1ppQN/rp1p3p/1p1P3p/1P2P3/5P1B/P1P4P/R3K3 b Q -|e7e6 g7f8 e8d7 h7f6|m2
1r3rk1/ppp4p/7b/3b1p2/1n6/P7/1PP2PP1/4q1K1 w - -|g1h2 h6f4 g2g3 e1h1|m2
5r2/7p/b3k2p/2P1p2P/P7/8/2p1R1K1/5q2 w - -|g2g3 f8f3 g3g4 f1h3|m2
r2qkb1r/pppb1ppN/4p2p/3p4/1n1P4/3QBN2/PPP1PPPP/2KR1B1R w kq -|c2c3 b4d3|t
8/1R3bk1/8/Pp5p/5p1P/8/1r5r/4K3 w - -|b7f7 g7f7 a5a6 b2b1|m2
r2r2k1/1p3ppp/p7/8/2P5/8/P3q1PP/3b1K1R w - -|f1g1 e2e1|m1
8/6kp/4Q1p1/4Bp2/4P3/P2r1N2/P5PP/5RK1 b - -|g7f8 f3g5 d3d7 e6d7 f8g8 d7c8|m3
N2k4/p2n2p1/1p6/5p2/3Q1P1r/8/PPP4P/RK1R4 b - -|d8c8 d4d7 c8b8 d7c7 b8a8 c7c8|m3
rnb2knr/ppp2ppp/3qp3/1N1p4/3P4/8/PPPQPPPP/R3KBNR b KQ -|h7h6 b5d6|t
3r2k1/pp3pp1/3p3p/P1bP4/8/7P/1P2q1P1/R5KR w - -|g1h2 e2e5 g2g3 e5b2|m2
4k3/p3R1R1/8/7p/7P/8/PPK5/8 b - -|e8d8 e7a7 d8c8 a7a8|m2
6k1/5pp1/1p5p/1r6/1P2b3/2K2p1P/5P1R/1r6 w - -|c3d2 b1b3 h3h4 b5d5 d2c1 b3b1|m3
r1bqk2r/p1Bnbppp/p3p3/8/3Pp3/8/PPPQNPPP/R3K2R b KQkq -|d7b6 c7d8|t
1r6/pp2k1pp/8/8/4p1P1/8/PPP2bPP/RK2R3 w - -|a2a3 f2e1|t
1k6/6pp/p7/7P/8/5P2/6P1/1R1K1B1R b - -|b8a7 h1h4 a7a8 h4a4 a8a7 a4a6|m3
r3k1r1/1pp2ppp/p3p3/8/1q4PP/4n3/1K6/5bR1 w q -|b2a2 f1c4 a2a1 e3c2|m2
8/6R1/7p/1p4p1/2b1p3/P1Krk3/1P6/8 w - -|c3c2 c4b3 c2b1 d3d1|m2
8/p1p1kp1K/2p3p1/2Pp4/2r5/7p/8/8 w - -|h7g7 c4h4 g7g8 e7f6 g8f8 h4h8|m3
2kr1b1r/pppn1ppp/1q2pn2/1N1p1b2/3P4/4B3/PPPNPPPP/2RQKB1R w K -|d2b3 b6b5|t
r1b2rk1/1pp2p1p/p2pq3/4p1N1/8/P2P4/P1P2PPP/1Q2KBR1 b - -|c8d7 g5e6|t
3rk3/3b2p1/p3p3/1p2N3/1P6/P6P/3R2K1/8 w - -|h3h4 d7c6 g2g1 d8d2|t
1k1r4/5R2/Q1pB2p1/3P3p/1p6/1B6/2P3PP/6K1 b - -|d8d6 a6b7|m1
r4rk1/pp3ppp/3p4/2pP2b1/1nB1P3/1Pq5/2P5/1KR1R3 w - -|c1d1 c3c2 b1a1 c2a2|m2
r1b1kb1r/ppp1pppp/n1q2n2/8/4N3/5Q2/PPPPNPPP/R1B1KB1R w KQkq -|e2d4 c6e4 f3e4 f6e4|t
4r1k1/1pp4p/p3r3/q5p1/6P1/7P/2R1rB1K/8 w - -|c2d2 a5d2 h3h4 e2f2 h2g3 e6e3|m3
6R1/2p5/8/4rk1p/5p2/5K1P/4r3/8 w - -|g8e8 e5e8 h3h4 e8e3|m2
8/6p1/p1Q5/4r3/1k2B1P1/P7/1PP2P1P/1R4K1 b - -|b4a5 b2b4|m1
rk2Q3/8/2p4p/1pP1N3/1p5P/3P4/P4PP1/5RK1 b - -|b8a7 e8d7 a7a6 d7c6 a6a7 c6b6|m3
3k3r/2p1b3/2P3QB/5p2/P7/7P/1nP2P1P/1R1R2K1 b - -|d8c8 g6f5 c8b8 f5b5 b8a8 b5b7|m3
r4rk1/5ppp/5n2/Pp1p4/5p2/2q5/1bP2P1P/1R1K2R1 w - b6|a5b6 f8e8 b1b2 a8a1 b2b1 a1b1|m3
1k6/Q7/8/2B4p/4NR2/2P5/5KP1/8 b - -|b8c8 f4f8|m1
5rk1/1pp4p/pq6/6p1/6P1/5K1P/3r1B2/4r3 w - -|f3g3 b6f2|m1
8/7p/P7/K4p2/8/4k3/8/8 b - -|f5f4 a6a7 f4f3 a7a8q|t
r1b4r/ppQ3p1/4p2p/2bk1B2/2P5/8/P4PPP/1R2K2R b - c3|d5c4 b1c1 c4b5 c1c5 b5a6 c7a5|m3
5rk1/pp3p2/2n5/7p/4PPp1/8/P2rq2P/KR3R2 w - -|b1e1 d2a2 a1b1 e2c2|m2
r2qk2r/p1p2p1p/3b1n2/3p2p1/P1pPP3/4P2P/1PPN2nP/R1BQ1K1R w kq -|e4d5 g2e3|t
8/5Qpk/5P2/5R1p/4P3/8/4nBPK/3r4 b - -|d1h1 h2h1 e2g3 f2g3 h7h8 f7g7|m3
2r2k1r/2p2R1p/p1P1Q1P1/8/5P2/1P6/P4P2/6K1 b - -|f8g8 e6c8|m1
r1bqk2r/ppp2ppp/8/2bpp3/3nn3/N2B1P2/PPPP2PP/R1BQK1NR w KQkq -|h2h3 d8h4 g2g3 h4g3 e1f1 g3f2|m3
r1b1k3/1ppp1p2/p7/3P4/3R4/2n1Q1P1/PnP4P/6KR b - -|c3e4 d4e4 e8f8 e3h6 f8g8 e4e8|m3
1kr5/2pR3p/4p1p1/4P3/1Q6/8/PPP2PPP/1K6 b - -|b8a7 d7d3 c8b8 d3a3|m2
8/5p2/p3b3/4q3/8/1k2K3/8/8 w - -|e3d3 e6g4 d3d2 e5c3|m2
4k3/2R5/4p3/4P2p/2p1P3/2B1KPp1/1P1R2PP/8 b - -|h5h4 h2h3 e8f8 d2d8|m2
r4rk1/p2pnppp/3p4/4p3/PQ2P3/8/1Pn2PPP/2N1KB1R w - -|e1d1 c2b4|t
N7/p4Q2/3p2nk/7P/4PP2/PN6/2P3P1/4K2R b K -|g6h8 f7g8 h8f7 g8g6|m2
3r2kr/p1p2ppp/qpn5/8/2b1P3/3NP1P1/P1P1P2P/1RK2B1R w - -|d3e1 a6a3 b1b2 a3e3 c1b1 d8d1|m3
4r2k/1p6/7p/p2P1b2/P4p2/1P3p2/2r2P1P/3RK1R1 w - -|e1f1 f5d3 d1d3 c2c1 d3d1 c1d1|m3
1k1r4/pp2q3/2p5/8/1K3P2/2R4P/PPb5/8 w - -|c3c5 d8d4 b4a5 e7d8|m2
r3k2r/pp3p1p/2p2Q1b/3pP1p1/8/P3P1B1/RP1N1PPP/4K1NR b K -|e8d7 f6f7 d7c8 e5e6 a8b8 f7d7|m3
8/p1p1k2p/4p3/P7/r7/1r3KP1/8/5R2 w - -|f3e2 a4a2 e2d1 b3b1|m2
8/1k1b2Q1/8/p7/pP3K2/P1R4P/2P5/8 b - -|a5b4 g7d7 b7a6 c3c6 a6a5 d7d5|m3
1k2R3/8/2B5/B7/2NK3P/6P1/5P2/8 b - -|b8a7 e8a8|m1
3r1Bk1/p1Q3p1/4p3/3pP1p1/8/2P1P3/P1P2PP1/1R2K3 b - -|d8f8 b1b7 f8f7 c7f7 g8h8 f7g7|m3
1k2Rb2/5p1r/pq4pp/1Nr5/P2Q4/8/2P2P1P/2R2K2 b - -|b8b7 d4d7 c5c7 b5c7|t
r1b1r1k1/pp1nbppp/1q2pn2/1Bpp4/3P4/2N1P3/PPPBNPPP/RQ3RK1 w - -|c3a4 b6b5|t
5rk1/5p2/3r1Ppp/8/1R6/p7/P4P1P/1K6 w - -|b4f4 f8c8 f4d4 d6d4 f2f3 d4d1|m3
r1bq1r1k/pppn1pRp/4p2B/4P1N1/8/2PQ4/P1P2P1P/R4K2 b - -|f7f5 e5f6 d7f6 g7h7 h8g8 d3g6|m3
r1b1k2r/ppp2pRp/8/3p4/1R2nP2/P1B5/2q1N2P/4KB2 w kq -|e2g1 c2c3 e1e2 c3d2 e2f3 d2f2|m3
rkb5/pp4Q1/2Nb4/3p4/4p3/P6P/2P2PP1/R5K1 b - -|b7c6 a1b1 d6b4 b1b4 c8b7 g7b7|m3
r1b1k2r/pppp1ppp/n2b1q2/3Np3/6n1/P2PBN2/1PPQPPPP/R3KB1R b KQkq -|h7h6 d5f6|t
5k2/ppp4p/5Prp/3b4/4pbP1/3K3P/r7/8 w - -|d3d4 c7c6 f6f7 a2c2 g4g5 c2c4|m3
7r/1p3pp1/Npk2b1p/7q/3p1P2/8/2P1K1P1/3r4 w - -|e2f2 f6h4 g2g3 d1d2 f2e1 h5e2|m3
3rkb1r/p1p1p1pp/2p1Q3/2Np4/3P4/4P2P/PPPB1R2/RN4K1 b k -|g7g6 e6f7|m1
8/prp1q1kp/2p5/5p2/2pP4/2P1P3/P1P2PP1/3R2K1 w - -|d1d2 b7b1 d2d1 b1d1 g1h2 e7h4|m3
r3k2r/ppp2ppp/8/3np3/8/6P1/PP1K1q1P/R5R1 w kq -|d2c1 d5e3 g3g4 f2c2|m2
6B1/pp3p2/1k6/1P1p3p/1KnP4/4r3/1r6/8 w - -|b4a4 e3a3|m1
2r1r1k1/p1p2ppp/2p5/8/3pP3/3qbB2/6P1/7K w - -|f3h5 d3e4 h5f7 g8f7 h1h2 e4h4|m3
r1b1k3/1pp3p1/p2p2P1/8/3nP1p1/2KP1q2/PPr5/2R2Q2 w q -|c3d4 c7c5 d4d5 e8e7 d3d4 c8e6|m3
3B2k1/6R1/8/6Rp/4P3/n7/1p3PPP/6K1 b - -|g8h8 g7g8 h8h7 g5g7 h7h6 d8g5|m3
rqr2k2/3b1p2/3p1P1Q/3P3p/ppp1P3/P1N5/1PP3P1/3R1RK1 b - -|f8g8 h6g7|m1
4kb1r/1p4pp/3q4/4Pp2/2RP4/p3P2P/P3KP2/2R5 b k -|b7b6 e5d6|t
rk6/7p/pQ4p1/1p6/8/4P3/q1P3PP/3R2K1 b - -|b8c8 d1d8|m1
1k6/ppp1p3/8/8/4pP2/3q4/P3KRrP/8 w - -|e2e1 g2g1 f2f1 g1f1|m2
7k/2r5/8/4N3/7P/5pR1/5P2/4R2K b - -|c7c3 e5f7 h8h7 e1g1 c3c4 g3g7|m3
1N4k1/rpR5/p7/2p4p/8/8/PPP3PP/R5K1 b - -|a6a5 a1d1 g8f8 d1d8|m2
7k/2p5/7p/6p1/2R1PK2/4r3/4q3/8 w - g6|f4e5 e2c4 e5f6 c4e4 f6f7 e4f5|m3
8/8/1Q6/5R2/k4PP1/3K4/6P1/8 b - -|a4a3 f5a5|m1
8/p7/8/8/1P1PK1k1/Q7/7P/8 b - -|a7a6 a3g3 g4h5 e4f5 a6a5 g3g5|m3
8/5Qpk/3p4/2p4p/2P1P2n/1P4R1/P2R3P/7K b - -|h4f5 e4f5 h7h8 f7g7|m2
3r4/3R4/8/7P/2N5/1P3k2/8/2K5 b - -|d8d7 c4e5 f3f4 e5d7|t
r2k3r/1b2Q1Rp/p7/8/8/2PPp3/PP2P2P/R3KB2 b Q -|d8c8 e7c7|m1
5Q2/7R/4bp2/3p1kp1/8/P2P4/1PP2PP1/1R3K2 b - -|g5g4 h7h5 f5g6 h5h6 g6f5 f8f6|m3
4r1k1/1pr2pp1/p6p/3p4/P2Pq1b1/1P6/4NR2/3K4 w - -|d1e1 c7c1 e1d2 e4c2|m2
8/6r1/p7/P2k4/P5K1/8/8/5q2 w - -|g4h4 f1h1|m1
r4rk1/p1p3pp/3p4/4p2P/P2B4/5qn1/6KR/8 w - -|g2h3 g3f5|m1
1r3r1k/p2n1ppp/3p4/2p5/3PBb2/1PP4P/P2K2P1/5q2 w - -|d2c2 c5c4 d4d5 f1c1|m2
6k1/p1p2ppp/2p2P2/8/2P5/1P1n3P/1r3qPK/8 w - -|c4c5 f2g2|m1
4r3/6k1/p3B1p1/7p/PP6/3P1n1P/2P5/R1R4K w - -|e6c4 e8e2 a4a5 e2h2|m2
r7/1kp4p/8/p1p3P1/P4r2/5K2/RP4P1/5R2 w - -|f3e3 f4f1|t
2k2r2/6R1/2N5/3Rp2p/4P3/2PP3P/1P4P1/6K1 b - -|f8f1 g1f1 h5h4 d5d8|m2
r1b1k1nr/pppnbppp/3p4/3N4/B7/4P3/PPP2P1P/R1B1K1NR b KQkq -|g8h6 d5c7|t
r2qkb1r/ppp1pppp/4b3/3pP3/2PP1B2/2nB1N2/P1P1QPPP/R3K2R w KQkq -|h1f1 c3e2|t
rnbBk2r/ppp2ppp/4p3/3pP3/8/2bP1N2/P1P2PPP/R2K1B1R w kq -|a1b1 e8d8|t
r1b1k2r/p1p2p1p/1n3qp1/3Q4/3P4/2P2N2/P3PPPP/R3KB1R w KQkq -|e2e4 b6d5|t
r4k2/p4p2/2p5/8/2b5/P1P5/1Pr4b/R5K1 w - -|g1h1 c4d5|m1
Q7/7R/2k5/5K2/8/8/8/8 b - -|c6d6 a8c8 d6d5 h7d7|m2
2r4k/pR4R1/p1p5/8/1P6/P4p2/1P1N3P/6K1 b - -|c8f8 g7h7 h8g8 b7g7|m2
r1bqkb1r/ppp1nppp/2n5/4p1B1/3pP3/3P4/PPPN1PPP/R2QKBNR b KQkq -|e7f5 g5d8|t
r4rk1/p1p3pp/4p3/4qp2/b1P5/3P1K2/P4PPP/5R2 w - -|d3d4 e5e4 f3g3 e4g4|m2
8/K7/2k5/1r2n3/4p3/8/8/7q w - -|a7a8 h1a1|m1
r3r1k1/p1p2ppp/3p4/3P4/1P4b1/4B1P1/1P2KP1P/1q6 w - -|e2d2 b1b2 d2d3 g4e2|m2
8/1P6/3p1P2/k2Pp2p/4Pb2/3K3P/5P2/5R2 b - -|a5a6 b7b8q f4d2 d3d2 a6a5 f1a1|m3
2b5/rp1p4/p2p2Rp/3P2k1/8/P2BP3/1PP1K1P1/8 b - -|g5h5 e2f3 a7a8 g6g4 a8b8 d3g6|m3
4rrk1/p1p2p1p/2p1pq2/3p4/3Pb2P/P7/1KP2P2/8 w - -|b2b1 f6f2 h4h5 f2c2 b1a1 c2b1|m3
2r3k1/p4Qpp/2p5/1pP5/3pp3/1B1P4/PP4PP/4KR2 b - -|g8h8 f7f8 c8f8 f1f8|m2
6k1/p1p2pp1/3b4/7p/P7/1P3K2/2Pr1r2/RR6 w - -|f3e3 f7f5 a4a5 d6c5|m2
1r1k1b1r/ppp1pppp/3qb3/1B6/2N1nP2/8/PPP3PP/R2Q1RK1 b - -|e4g5 c4d6|t
rk6/p4p2/1p6/1P5P/2R5/3bPp2/1b2r3/5K2 w - -|c4f4 e2g2 f1e1 b2c3 e1d1 g2g1|m3
1r2r1k1/5pp1/p6p/p1p1p3/q1Pn2P1/2RP3P/1P4PR/1K3B2 w - -|c3c1 b8b2 b1b2 e8b8 b2c3 a4b4|m3
r1b1k2N/1p4pp/p3pn2/3p4/3P1P2/4P1P1/1qP3P1/2R1Q1KR w q -|e1e2 b2c1|t
r3r1k1/pp3pp1/8/7P/3N4/6qb/P1P1K3/2RR4 w - -|d4e6 e8e6 e2d2 a8d8|m2
rn1qkb1r/ppp1pppp/4bn2/3p4/2B1P3/3P4/PPP1QPPP/RNB1K1NR w KQkq -|c1d2 d5c4|t
1r4k1/5p2/6pp/8/5R2/P2P4/1PR3Pb/5KBq w - -|f4f2 b8e8 a3a4 h1g1|m2
rq1k1b1r/p3pppp/n7/2pQ2B1/3P4/P7/1PP2PPP/R3KB1R b KQ -|b8d6 d5d6 d8c8 f1a6|m2
r5k1/p1p1b1pp/2b1p3/1pPpP3/5r2/4B3/P1P3PP/2R1KB1R b K -|b5b4 e3f4|t
r1bqk2r/pppn1ppp/4p3/3pN3/4n3/3PPN2/PPPK1PPP/R2Q1B1R w kq -|d2c1 e4f2 d1e1 f2h1|t
r1b2rk1/1p1pQp1p/6p1/2B5/p3NP2/8/PPP2PPP/2R1R1K1 b - -|f8e8 e7e8 g8g7 e8f8|m2
5r1k/1pp3p1/p3br2/5pN1/3Q3p/P1BB4/P4PPP/R4RK1 b - -|e6c8 d4h4 f6h6 h4h6 h8g8 h6g7|m3
3r2k1/p7/6P1/1p4Rp/1P3p1P/3b4/1r3P2/3K4 w - -|g6g7 d3f5 d1e1 f4f3 g5g6 b2b1|m3
rn1qk2r/ppp1bppp/3p1n2/4p3/4P1b1/P2P1N2/1PPN1PPP/R1BQKB1R w KQkq -|f3h4 g4d1 e1d1 f6g4|t
1k6/6pp/Pp6/4p3/5p2/R3nP1P/1P6/2r3KR w - -|g1h2 c1c2 h2g1 c2g2|m2
2rr1b1k/pp6/8/6Qp/2pP3P/8/KP1N2R1/8 b - -|d8d4 g5g8|m1
8/2p3p1/5k2/5p1p/2p1rP1P/5K2/1rP5/2R5 w - -|c2c3 b2e2 f3g3 e4e3|m2
1r1r4/ppp3k1/q4p1p/6p1/4N2P/2B5/1PP2QR1/1R4K1 b - -|a6a2 f2f6 g7g8 f6g7|m2
r1bq1rk1/p2pnpp1/3p4/1N4N1/3Q4/8/PPP2PPP/R4RK1 b - -|d8e8 d4h4 a8b8 h4h7|m2
5k2/6R1/5Q2/8/8/7P/2P5/2K5 b - -|f8e8 f6e7|m1
8/8/8/8/2Rkr3/5K2/8/8 b - -|d4e5 c4e4|t
r1b1kb1r/ppp1pppp/8/3q4/2Pn4/8/PP1N1PPP/R1BQKB1R b KQkq c3|c8e6 c4d5|t
3k4/3n1p1p/1pQ2n2/3N4/3Pr1p1/P3P2P/1RP2PP1/2R3K1 b - -|f6g8 c6c7 d8e8 c7c8|m2
8/8/8/2p5/5k1p/3q3K/5P2/5R2 w - -|h3g2 h4h3 g2h2 d3f1 f2f3 f1g2|m3
3k4/pp5N/8/2b2p2/8/3p3P/1P1PnPP1/5K1R w - -|f2f4 e2g3 f1e1 g3h1|t
r4k2/p1R1Q3/5pp1/3P4/1p3B2/3P4/P4PP1/4K3 b - -|f8g8 e7g7|m1
N3k2r/1p2n1pp/p2Q1p2/8/2B1RB2/P7/P1P2KPP/7R b - -|a6a5 d6e7|m1
4r1k1/5pp1/6np/3b4/1p6/3PB3/1P1QK1PP/r3R3 b - -|g6e5 e1a1|t
2B1r3/5p1p/2p4p/4b3/Pkp3P1/4RKP1/1P3P2/8 b - -|e5h8 e3e8|t
rnbqkb1r/pp3ppp/5n2/1B1p2B1/3pP3/8/PPP2PPP/R2QK1NR b KQkq -|f6d7 g5d8|t
2q5/2pk2Qp/6p1/3B4/5P2/1RQ5/5PPP/4R1K1 b - -|d7d6 c3c6|m1
k4r2/3R1pp1/2Q2n1p/4N3/7P/8/PPP2PP1/5RK1 b - -|a8b8 c6b7|m1
rnb2rk1/pppp1ppp/3bqB2/4n3/4P3/2N3Q1/PPP1NPPP/R3KB1R b KQ -|e6g4 f6e5 g4g3 e5g3|t
1r6/1k6/8/R2N1p2/3P3p/P1N1P2P/P4PP1/1R4K1 b - -|b7c6 b1b8 c6d7 a5a7 d7c6 b8b6|m3
6Q1/8/8/8/P3K3/7P/1P1k4/8 b - -|d2e2 g8g2 e2d1 e4d3 d1c1 g2c2|m3
6kr/2P3pp/4p3/4P3/2r1P2P/8/K5P1/5B1R b - e3|h7h5 f1c4|t
r1b2rk1/p1pn2pp/2p1q3/5p2/3Pp3/PRP2N2/2PQ1PPP/5RK1 b - -|g8f7 f3g5 f7e7 g5e6|t
r3k3/3n1p1p/2R5/p7/3Pp1nq/2P5/P1P2PKP/2B5 w q -|h2h3 h4f2 g2h1 f2h2|m2
8/8/2Q5/3p4/8/8/3k1PK1/5R2 b - -|d5d4 g2f3 d4d3 c6c1|m2
r3k2r/pp1n1p1p/2p5/2b1p1p1/4P3/3BB3/PPP1K1PP/R6R w kq g6|e2e1 c5e3|t
1r1qkr2/4b2p/2NBQ1p1/1p1RP3/2P5/8/P4P1P/1R4K1 b - -|b5c4 b1b8 d8c8 b8c8|m2
r1b1kbnr/pppq1ppp/2n1p3/3pN1B1/8/3P1N2/PPP1PPPP/R2QKB1R b KQkq -|a8b8 e5d7|t
1k6/1p1r4/3P1p2/3P4/4NQ2/4P3/1P4PP/3RKB1R b K -|d7d6 f4d6 b8a8 d1a1|m2
2r1kb1r/p4ppp/2p1b3/1Q6/1n1p4/3P4/PPP2PPP/RNB2RK1 w k -|f1d1 c6b5|t
2k5/ppp5/2np2p1/8/P3qP1r/4p3/R5K1/8 w - -|g2g3 e4f4 g3g2 f4g4 g2f1 h4h1|m3
r1b2rk1/pp1pnppp/2n5/3P4/3p4/4BN2/PPPK1PPP/R4B1R w - -|g2g3 d4e3|t
8/p1p5/1p1k3p/3p3P/5n2/5r2/r7/4K3 w - -|e1d1 f3f1|m1
r1b1r1k1/ppP3pp/8/5p1q/8/3P1K2/P4PPP/3QNB1R w - -|f3f4 g7g5 f4g3 f5f4|m2
4k2r/p1p1bppp/8/2P5/4p3/1PKrP1P1/5P2/1q6 w - -|c3b4 d3b3 b4a5 b3a3|m2
1Qb3kr/1pN2ppp/8/3p4/3P4/4B3/PP4PP/R3K2R b - -|f7f5 b8c8 g8f7 c8e6 f7f8 e6e8|m3
8/7P/8/8/2B2K2/4Q3/8/4k3 b - -|e1d1 c4b3|m1
3r4/Q3b1p1/1B1p4/1k2p2p/4P3/2N5/PPP2PP1/3R2K1 b - -|b5b4 a7a4|m1
3q2k1/p1p3p1/1p1pQp2/8/5P2/P1N1B1P1/1PP1NKB1/R7 b - -|g8h7 a1h1 h7g6 f4f5|m2
7b/p1p1r2k/2B5/8/8/P1P1P3/1R4PP/1b4K1 w - -|c3c4 h8b2|t
4r1k1/ppp2p1p/2p5/5bp1/8/1P1q4/P5P1/R2K3R w - -|d1c1 d3c2|m1
r4rk1/pppb1ppp/2n5/2q4n/4PK2/8/PPPN2PP/R2Q1B1R w - -|f4f3 c6d4 f3e3 d4c2 e3d3 h5f4|m3
r2qk1nr/pppb1ppp/2nbp3/3p4/3P2Q1/3BP3/PPPN1PPP/R1B1K1NR b KQkq -|d8c8 g4g7 e8e7 g7h8|t
5r2/1kp1Rpp1/p2p3p/B1p2P2/5P2/4R2P/2P3PK/8 b - -|b7c8 e3b3 c8d8 e7c7 d8e8 b3b8|m3
r3kb1r/1pp2ppp/1pn1b3/8/4pN2/P7/1PPQ1PPP/R3KB1R b KQkq -|f8b4 c2c3|t
rn1qkb1r/ppp2ppp/2np4/4p3/2N3b1/3P3N/PPPBPPPP/R2QKB1R w KQkq -|e2e4 g4d1|t
7k/8/1P6/2P1p1R1/2P5/4K1P1/r5P1/4R3 b - -|a2a3 e3e4 a3a7 b6a7 h8h7 e1h1|m3
2k4r/ppp2pp1/8/2p1b3/7p/PP5P/K2q2P1/5B1R w - -|a2b1 d2b2|m1
r3k2r/ppp2ppp/8/7q/1P1n4/3P2p1/P2N1n1P/R1K2B1R w kq -|d2e4 h5d1 c1b2 d1c2 b2a3 d4b5|m3
r1bqkb1r/1pp1nppp/p7/4n3/3PP3/2P3PP/P1P1NK2/R1BQ1B1R w kq -|d4e5 d8d1|t
4k2r/5p2/p6p/2b1pq2/8/PPp4P/2PK4/RR6 w k -|d2e1 f5f2 e1d1 f2d2|m2
3r2k1/6p1/4p3/p6p/P3b2P/8/5qPK/8 w - -|h2h1 f2g2|m1
1k1r3r/1pp1bpp1/p2pb2p/P3p3/2PqP1P1/3P1Q2/1P2BP1P/1RB1KR2 b - -|h8g8 c1e3 e6g4 f3g4|t
8/r2p2k1/p2P3B/1p2P2Q/r7/5pP1/PP3P2/3RR1K1 b - -|g7g8 h5g6 g8h8 g6g7|m2
8/1ppk1p1p/8/1p6/3p4/r1nK4/4r3/8 w - -|d3d4 c3a4 d4d5 a3d3|m2
3r2k1/p4p2/bp6/8/3rP2p/2RB4/PP2KPPP/7R b - -|g8h8 d3a6|t
2b3r1/7p/7R/QkpR4/1p3p2/1P4P1/P1P3PP/6K1 b - -|b5a5 d5c5|m1
r1bqk2r/ppp2ppp/2n1p3/3p4/1b1P4/2BBPN2/PPPQ1PPP/R3K2R b KQkq -|g7g5 c3b4|t
6k1/p2nR1pp/1p6/2p3Pb/5R2/1PBP3P/P1P5/6K1 b - -|d7b8 e7g7 g8h8 g7g6|m2
2r3k1/pp5p/6pP/8/5R2/Pq2p3/1P2r3/1K3R2 w - -|f4f8 c8f8 f1f8 g8f8 a3a4 b3b2|m3
r5kr/ppp3pp/8/3P4/P5P1/8/1P2bPKP/5q2 w - -|g2g3 g7g5 b2b3 f1g1 g3h3 e2g4|m3
6kr/p1R4p/5p2/rp6/6P1/8/2P2P1P/1R4K1 b - -|a5a1 b1a1 g8f8 a1a7 f8e8 a7a8|m3
3rk2r/ppp2p2/3b1P1p/3pp1p1/PPq2NQ1/2P1P1P1/3B1P1P/R3K2R w KQk -|f4e2 c4g4|t
2k2b1r/2p3pp/2p5/2P2pB1/4nP2/7P/P1r3K1/4R3 w - -|g2g1 f8c5 e1e3 e4g3 g5f6 c5e3|m3
1r4k1/3q3p/2p2Q2/1p1p1R2/4p3/7P/PP6/1K4R1 b - -|d7g7 f6g7|m1
3k1b2/5p2/p7/N7/8/5r2/Pr5P/n4K2 w - -|f1g1 f8c5 g1h1 f3f1|m2
1rbk4/2n2p2/3pp2b/1p4N1/2pP3r/N7/PPP3P1/2KR1B1R w - -|h1h4 h6g5 c1b1 g5h4|t
r5k1/pb6/p3p1p1/4Bp2/3P2pP/3q1P2/4n2K/8 w - -|f3g4 f5g4 e5d6 d3h3|m2
r3k2r/pppb1ppp/3b4/1B1P4/5p2/5P1P/q1PK1PP1/7R w kq -|b5e2 d6b4 d2d3 a2d5|m2
6k1/2p3pp/p5r1/8/4p3/P3P3/1PP4q/R1BrK3 w - -|e1d1 g6g1|m1
5k2/7p/2b2B2/R1p1P3/8/7P/QP4P1/6K1 b - -|h7h5 a2e6 c6b7 e6e7 f8g8 e7g7|m3
4k2r/2pr1ppp/1n2pn2/3p4/3P4/PPb1PPN1/4BP1P/R1B1K2R w KQk -|c1d2 c3a1|t
1k4rr/ppp1bp1p/3p3p/4pK1P/4P3/P2P1qR1/8/8 w - -|g3f3 g8g5|m1
3rk1r1/p1p1n1p1/2n2pp1/8/3Pb3/1P2P3/P1p1KP1P/1q6 w - -|f2f4 c2c1q d4d5 b1a2|m2
rk6/p1p5/R2r2p1/8/1b6/3P4/1PP2PPP/6KR w - -|b2b3 d6a6|t
1k6/5R2/1p2r2p/pBp5/P7/2P1P3/4R1PP/1K6 b - -|e6e3 e2e3 b8a8 e3e8|m2
r1b1k2r/ppp1b2p/1q2p1p1/3pPp2/3P3Q/3N4/PP1N1PPP/R1B1K2R w KQkq -|e1f1 e7h4|t
r3kb1r/pppqppp1/7p/1QP5/2pP4/4PN1b/PP3P1P/R1B1R1K1 w k -|b5b7 d7g4 g1h1 g4g2|m2
8/5Q2/2k5/3p4/1P6/P7/2P2P2/3R1R1K b - -|c6b5 f7b7 b5a4 b7a6|m2
2R3k1/6p1/7p/3b1p2/8/3PB1Q1/1P2K1PP/8 b - -|g8h7 c8c7 d5f7 c7f7 h7g8 g3g7|m3
6kr/p1p2ppp/p2p4/3P4/6bP/8/P7/3q1K1R w - -|f1f2 d1e2 f2g3 e2f3 g3h2 f3f2|m3
r3k2r/ppp1qpp1/3b4/7p/4p3/3P4/PNnN1PKP/R2b1B1R w kq -|b2d1 e7g5 g2h3 g5g4|m2
1k3r2/pp3ppp/q7/3rp3/8/2Q5/PP2RB2/2R3K1 b - -|a6e2 c3c7 b8a8 c7c8 f8c8 c1c8|m3
r1b3k1/1p1p4/6p1/pNpBQP2/7q/8/PPP5/1K4R1 b - -|g8f8 f5g6 h4g5 g1g5 a8b8 g6g7|m3
1k2r3/p1p2ppp/8/1pPr4/5q2/P2P3P/1P5P/R3RK2 w - -|f1g1 d5g5 g1h1 f4f3|m2
4Q3/p7/1pp5/1k1R2p1/4N3/7P/PP1b2P1/1K5R b - -|b5a4 e8c6 b6b5 c6b5|m2
rkr5/p1n5/7p/1pQ5/2P5/P7/1P3PPP/R2R2K1 b - -|b5b4 c5b4 c7b5 b4b5 b8c7 d1d7|m3
1r1r2k1/p2P2p1/3Q4/1p3R2/1P6/6P1/8/6K1 b - -|g8h8 f5h5 h8g8 d6e6 g8f8 h5h8|m3
r1b1k2r/pp1n1pbp/8/2ppP3/3PnBP1/2P5/Pq2NPP1/RQ2KB1R b KQkq -|g7e5 b1b2 e5f4 e2f4|t
r1bq1rk1/pppn1ppp/5n2/2b1p1B1/6P1/2NP1Q1P/PPP1BP2/R4RK1 b - -|f6g4 g5d8|t
8/2r3p1/6k1/5p2/R1p5/P1P5/1KP5/6q1 w - -|a4a8 c7b7 b2a2 g1b1|m2
8/6k1/1q4p1/7p/2r5/4K2P/8/8 w - -|e3f3 b6b3 f3e2 c4c2 e2d1 b3b1|m3
7r/1pp3k1/7p/2P5/6R1/p7/P3QPPP/R5K1 b - -|g7f7 a1e1 h8g8 e2e7|m2
2k5/1R6/8/6N1/P7/5B2/1PP3P1/1K6 b - -|c8d8 g5e6 d8c8 b7a7 c8b8 a7a8|m3
r3k1nr/p1p2ppp/4p3/N1b1P3/3qb3/7P/PP1P1PP1/R1B3KR w kq -|h1h2 d4f2 g1h1 f2e1|m2
6kr/6p1/p1P4p/5p2/8/4q1K1/3R4/1r6 w - -|g3g2 b1g1 g2h2 e3g3|m2
5rk1/5ppp/4b3/4r3/p7/Pn2b3/1K4PP/4R3 w - -|g2g3 e3d4 b2c2 f8c8 c2d3 c8c3|m3
r1r3k1/pp1n1ppp/3p4/4p3/qnP3B1/3PB3/2R2PPP/3K2R1 w - -|g4d7 a4c2 d1e1 b4d3 e1f1 c2d1|m3
4k2r/p1p2ppp/2p5/2b1P3/4p3/2Q5/P1P2PqP/3RKR2 b k -|c5b6 c3c6 e8f8 d1d8 f8e7 c6d7|m3
3k4/6R1/p6R/4P3/7p/2K4P/PP6/8 b - -|d8e8 h6h8|m1
1rbr3k/1p3p2/4P3/3p4/1b1B4/6RB/P1P4P/R1K5 b - -|h8h7 h3f5 h7h6 d4e3 h6h5 g3h3|m3
2R4k/5ppp/3n4/p5P1/4pPK1/8/P1P2PP1/3R4 b - -|d6e8 c8e8|m1
rnb1k1nr/ppp2ppp/4pq2/8/3p4/P1NP1N2/PBP1PPPP/R2QKB1R w KQkq -|f3h4 d4c3 b2c1 f6h4|t
6k1/1R3r2/p3Q3/5pp1/2PP1P2/8/6K1/8 b - -|g5f4 e6f7 g8h8 b7b8|m2
8/1p3pkp/2p5/2P5/1Pr2P2/r1P5/6KP/q7 w - -|g2f2 c4c3 b4b5 a3a2|m2
r3kbnr/pQpqpppp/3pb3/8/4P3/2N4P/PPPP1PP1/2R2KNR b kq -|f7f5 b7a8|t
r4rk1/pR3ppp/8/2p5/3qPpn1/b2P4/2P2PPP/1R2K3 w - -|e1d1 d4f2 b7b2 g4e3 d1c1 f2c2|m3
2rk1b1r/1Qp3pp/3p4/5B2/5P2/8/PPP4P/R1R3K1 b - -|c8a8 c1e1 a8b8 b7b8|m2
2r1r1k1/p1pbn2Q/1p2pp2/3pPpN1/3q3P/P7/PRPN1PP1/1R4K1 b - -|g8f8 h7f7|m1
3r2k1/1pp2b1p/1q2p2r/3p2Q1/1p1P4/P6P/1PP2PP1/2R1R1K1 b - -|h6g6 g5d8|t
r3qb1r/p1p2p2/3p1k1p/3n4/3Pb3/1K6/PP1Q1P1P/R3R3 w - -|d2e2 e8b8 e2b5 b8b5 b3a3 b5b4|m3
6k1/2p2ppp/p1r5/2q2pP1/2n2R1K/7P/8/8 w - -|f4c4 c5f2 h4h5 c6c4 g5g6 f2h4|m3
r3kr2/p4ppp/Q1p1p3/2bq4/4P2P/P4PP1/1P4K1/R1B5 b - -|c5e3 e4d5|t
r5k1/ppp1b1pp/8/q3p3/2P5/3P1N1P/nP3PP1/R1B2RK1 b - -|a2b4 a1a5|t
4rk2/pp6/7p/1P4R1/4K3/P1q2r1P/8/8 w - -|e4d5 f3d3|m1
r4k2/ppp5/8/8/bbP5/3P4/q2NBPPn/3RK2R w K -|e2h5 a4d1 h1h2 a2d2 e1f1 d2e1|m3
rnb1kb1r/pppqpppp/8/1Q1n4/8/8/PPPP1PPP/RNB1KBNR w KQkq -|g1e2 d7b5|t
5b2/2p1R2p/p1Nk4/6p1/P3B3/2P5/3R3P/1N1K4 b - -|d6c5 e7e5 c5b6 d2b2 f8b4 b2b4|m3
6kr/6p1/8/1pP2Q2/7p/4P3/PPPB2PK/R7 b - -|h8h7 f5e6 g8f8 a1f1|m2
r7/pp1R3p/8/k1Q3P1/2P4P/PP3P2/8/6K1 b - -|b7b5 c5b5|m1
r1b5/1p6/p3pQ1k/5p1N/7p/b7/2P2PPP/4KB1R b K -|h6h5 f1e2|m1
r1br2k1/pp1p1p2/3B1Npp/3Qp3/8/2P5/P1P2PPP/R4RK1 b - -|g8h8 d5f7 a8b8 f7h7|m2
4rk2/2p2pp1/1ppP3p/4p3/4P1q1/3Pb3/1r5P/3K1B1R w - -|f1e2 g4e2|m1
r1bb1rk1/1p1n1p2/p2p3p/P2Pp3/N1Q1Pp2/5N2/1qP2PPP/2R2RK1 b - -|d7b8 a4b2|t
8/1pp5/8/p7/P6P/3k1q2/8/4K3 w - -|h4h5 f3e2|m1
1r6/2kB1P2/p6p/1p4p1/2pQ1p2/2P2b2/P1P2PPP/4R1K1 b - -|f3b7 d4c5 b7c6 c5c6 c7d8 f7f8q|m3
r1b1k2r/ppp2ppp/5b2/3P4/2p1p3/q7/5PPP/3R2KR w kq -|f2f4 a3e3 g1f1 f6h4 d5d6 e3f2|m3
r4rk1/pppb1ppp/4p3/4Pq2/3P1n2/4N3/PPP2PPP/3QRRK1 b - -|g7g6 e3f5|t
2k1Q3/5p2/7p/3b4/8/B4N2/P1PP1PPP/1Q3RK1 b - -|c8c7 b1b8|m1
1rb2rk1/ppp2ppp/4p3/3p3n/3P4/PB2PP2/1PP3Pq/1RBR1K2 w - -|g2g3 h5g3 f1e1 h2e2|m2
6r1/7p/b3k2p/2P1p2P/P7/6q1/2p1R2K/8 w - -|h2h1 g3g1|m1
r3r1k1/pp5p/5p2/b3N3/P4P2/3q4/1n2K1PP/1R5R w - -|e2f2 a5b6 f2e1 d3e3 e1f1 e3f2|m3
r3kb1r/1pp2ppp/p3bn2/4n3/3q4/N1P5/PP1PBPPP/1RBQ1RK1 b kq -|e5c6 c3d4|t
2r3k1/p1p2ppp/b1Pp4/1P1Q4/2B5/5P2/PP5P/2KR3R b - -|g7g6 d5f7 g8h8 f7f6|m2
r1b1k2r/pppp1ppp/2nb1q1n/3Np3/2B1P3/5N2/PPPP1PPP/R1BQK2R b KQkq -|c6e7 d5f6|t
r2r2k1/pp3p1p/2p5/7p/2P1P3/3B4/bP5q/2K5 w - -|c4c5 d8d3 e4e5 h2d2|m2
r1b3kr/pppnq1pp/8/4p3/4P3/3P3Q/PBPK1PPP/R4B1R b - -|d7b8 h3c8|t
2r3kr/pp4pp/2pQB1q1/2N2p2/8/4p3/PPP5/R3BK2 b - -|g6f7 e6f7 g8f7 d6e6 f7f8 c5d7|m3
6k1/p1p2ppr/5n2/8/3Pb2P/P3P3/1P3PP1/1q2N1K1 w - -|g1h2 h7h4 h2g3 g7g5 d4d5 f6h5|m3
6rk/1p3pQp/8/3pB3/1q1P4/2RP4/1P3PPP/5K1R b - -|g8g7 c3c8 b4f8 c8f8|m2
5k2/1p5r/3N2p1/1p2P2p/2p4P/8/6P1/2R2RK1 b - -|h7f7 f1f7 f8g8 c1a1 g8h8 a1a8|m3
3Q4/1k4N1/r4N2/1p6/8/P3P3/3K2PP/2R5 b - -|a6b6 c1c7 b7a6 d8a8|m2
6k1/5p2/p6p/4p3/p1p2p2/P2b4/r7/3K4 w - -|d1c1 c4c3 c1d1 a2a1|m2
8/4Qpk1/4b3/1R6/3B4/7r/P1PK1P2/8 b - -|g7g8 e7g5 g8f8 g5d8|m2
r4rk1/pq1b1ppp/1p2pn2/2bpB3/3NP3/P2P1P2/1PP3PP/R2QKBR1 w Q -|e5g3 c5d4|t
r1k4B/p2pN1bp/2q4n/2p1P2p/1P2P3/N6P/P4PP1/R4bK1 b - -|c8d8 e7c6|t
4rrk1/ppp2p2/6qp/1P6/P2Pp2P/4P3/3Nn1N1/R1B2RK1 w - -|g1h2 g6g3 h2h1 g3h3|m2
4k3/p1p4p/1pb1p1r1/2bq4/8/P1P3N1/1P3PPP/R1Q2RK1 w - -|g3e4 d5e4 c1g5 g6g5 a3a4 e4g2|m3
5r2/k4ppp/p7/4B3/1r2n1PP/8/q6K/8 w - -|e5b2 b4b2 h2h3 a2a3|m2
r5k1/1p1R4/p7/3Pppp1/8/2QP1P2/P5PP/4R1K1 b - -|g5g4 c3e5 a8b8 e5b8|m2
4r1k1/6pp/p2Q4/p4B2/2P5/6P1/1P6/2RK4 b - -|e8e7 d6e7 g7g6 f5e6 g8h8 e7f8|m3
8/1R4B1/6p1/6pk/8/5PK1/7P/8 b - -|g5g4 f3g4 h5g5 b7b5|m2
r4r2/1ppkQp1p/p7/6N1/3P3P/8/PPP2PP1/R1B1R1K1 b - -|d7c6 e7c5 c6d7 e1e7 d7c8 c5c7|m3
2bR2k1/1pp3pp/4p3/4P3/2B3p1/4P3/rpP4P/5NK1 b - -|g8f7 c4a2|t
2rk1r2/p1p4p/1p2B3/7N/3Q4/3P1P2/PP4PP/n2K3R b - -|d8e8 d4d7|m1
r1b1k2r/p1p1nppp/1bp1p3/3p4/3P4/4q3/PPPN1PPP/R1BQ1RK1 w kq -|d2b3 e3e4|t
k7/p6p/8/1r6/6p1/2n3P1/K1PR1P1P/1n6 w - -|a2a1 b1d2 f2f3 b5b1|m2
r1b1k1r1/ppp2ppp/2n5/3NP3/5P2/4P1P1/PPP3P1/R1BQKB1q b Qq -|c8e6 d5c7|t
2r3k1/4Np2/5P2/8/7R/P6P/1P6/4R1K1 b - -|g8f8 h4h8|m1
2k5/2p3pr/p1n5/8/p1P5/3R3P/PB1P1n1K/1R6 w - -|b2g7 f2d3|t
r2qkbnr/ppp1pppp/2np4/8/4P1b1/3B1N2/PPPP1PPP/RNBQK2R w KQkq -|f3g1 g4d1|t
6k1/pp5p/2p2pp1/8/3r1B2/P2P1qP1/RP2r2P/2K3R1 w - -|a3a4 f3d3 f4d2 d4c4 d2c3 d3c2|m3
2r3k1/p4p2/1p6/4Ppp1/2P1b3/P7/1B1qB1PP/6KR w - -|h2h4 d2e2 e5e6 e2g2|m2
8/6p1/p7/1p2p1p1/3k4/3q4/1K6/8 w - -|b2c1 d3e2 c1b1 d4c3 b1a1 e2b2|m3
1r1q4/pppb2pk/2n1p1p1/4P3/1Q1P4/PN3r2/1P2KPP1/R4B2 w - -|g2f3 c6b4|t
3r1r2/p2p1p1k/2n5/6Rp/2Q5/4P3/PPP2PPK/1RB5 b - -|h7h6 c4h4 d8c8 h4h5|m2
3r4/pp1k3Q/8/3p4/3Np3/2P5/P1P2PPP/R3K2R b KQ -|d7c8 d4e6 c8b8 h7c7 b8a8 c7d8|m3
r1b4r/ppp3p1/2n1p2p/5kPQ/3Pp3/2P5/PP1N1PP1/R3KB1R b KQ -|g7g6 h5h3 f5g5 d2e4 g5f4 h3f3|m3
7R/p2b1kp1/8/5p2/5K2/6B1/3q2rP/8 w - -|f4e5 g2e2|m1
r2k4/ppp2ppp/n7/3P4/P7/B1P4P/2q1rKP1/6R1 w - -|f2f3 c2d3 f3f4 e2e4 f4f5 d3d5|m3
r3r1k1/ppp1Qppp/8/8/Pn2Pq2/8/bP3PPP/4KB1R w K -|e7d7 f4e4 e1d2 e4c2|m2
r1bqkb1r/pppp1ppp/2n2n2/4p3/5B2/2NP4/PPP1PPPP/R2QKBNR w KQkq e6|d1b1 e5f4|t
N4k1r/4n2p/1p1Q1p2/pR4p1/2B1RB2/P7/P1P1K1PP/8 b - -|g5f4 d6e7|m1
r4rk1/1pp1Bpb1/p3b2p/4p3/4P1p1/P1nP4/1qPNQ2P/1R4KR w - -|b1b2 c3e2|t
1rbq1rk1/pppp1ppp/4pn2/8/2BP1N2/2n1P3/PPP2PPP/R1BQ1RK1 w - -|f2f3 c3d1|t
r2qkb1r/ppp1pppp/2nn4/8/2N5/3P1N1P/PPP1KP1P/R1BQ3R w kq -|e2d2 d6c4|t
5b1r/pBp2p1p/5Q2/2k1p3/1p5p/3PB3/PPP2PP1/R4K1R b - -|c5b5 f6a6|m1
1k3b2/pp5p/3p4/1Qp1pP2/P6P/3Pqb2/1B4P1/4K2R w - -|e1f1 e3e2 f1g1 e2g2|m2
r4rk1/ppp4p/8/5bP1/2q5/8/PPP5/RK1R4 w - -|d1c1 f5c2 c1c2 f8f1 c2c1 c4e4|m3
7r/p1pk1ppp/5n2/3p4/5PbP/P3b3/1PP1q1PK/R1Q4R w - -|c1b1 e2f2 f4f5 e3f4|m2
r1bqkb1r/p1p2ppp/1pn1p3/3pNn2/3P4/5N2/PPP1PPPP/R1BQKB1R b KQkq -|b6b5 e5c6|t
8/ppN2k2/4pn1Q/4p2p/3pP3/7P/P1P3P1/R4RK1 b - -|f7g8 f1f6 a7a6 f6f8|m2
8/1pp2ppp/1k2nb2/8/R4P2/8/1r1r2PP/5RK1 w - -|h2h3 d2g2 g1h1 g2h2 h1g1 b2g2|m3
2k5/1pp2p1R/p2n4/8/1P1p4/1Q5P/P1P2P1P/3R2K1 b - -|d6e4 b3f7 c8b8 f7c7 b8a8 c7b7|m3
r3k2r/pp2bppp/2np1n2/4p3/q1P1P3/3P1N2/bP1BBPPP/R1KQ3R b kq c3|a7a5 d1a4|t
r1bqk2r/ppppnppp/8/2n5/5p2/3QP3/PPP1N1PP/RNB1KB1R w KQkq -|e3e4 c5d3|t
5Q2/8/7p/4k3/3p4/P6P/1P1R1PPK/8 b - -|e5e4 f8c5 d4d3 h2g3 h6h5 f2f3|m3
1k6/p1p2R1p/6p1/8/2Q5/PrP3K1/8/8 b - -|a7a5 c4c7 b8a8 c7a7|m2
1k6/7p/p2P4/1P2P3/2q1p3/8/2P3r1/BK6 w - -|b1b2 g2c2 b2a3 c2a2|m2
3k4/ppp2pp1/6p1/4n3/1nq3b1/4PP2/PPP1N1Pr/R2K1R2 w - -|f3g4 c4c2 d1e1 e5d3|m2
r3k1r1/ppp1bp1p/8/2P3p1/2P1q1K1/P5PP/8/8 w q -|g4h5 g5g4 c5c6 e4g6|m2
r3knr1/ppq3p1/6p1/3pP2p/2P5/4P2P/P1P2P2/RK5R w q -|c4d5 a8c8 c2c3 c7c3 d5d6 c3b4|m3
6k1/r2p3p/3q2p1/4b3/8/1PK4P/P7/7R w - -|c3c4 a7b7 b3b4 b7b4|m2
1r4k1/8/4n3/5q1p/8/P4pP1/1P3P1P/R5K1 w - -|b2b4 f5h3 b4b5 h3g2|m2
1r2k2B/ppp2Q1p/8/2b5/6P1/3PP3/PPP4P/R4RK1 b - -|e8d8 h8f6 c5e7 f7e7 d8c8 e7d8|m3
1r2kb1r/ppp2ppp/8/4p3/2n5/1KP5/PP2PPPP/3q1BNR w k -|b3c4 b7b5|m1
8/8/8/P3K3/2kp4/2p1R3/P1P1p3/8 w - -|a2a3 d4e3 a5a6 e2e1q|t
5bQ1/pppk2B1/4r3/6N1/6B1/P3p3/K5PP/8 b - -|f8g7 g8e6 d7d8 e6d7|m2
Rr3k2/3B1ppp/8/8/8/7P/5q1K/8 w - -|h2h1 b8a8 d7b5 a8a1 b5f1 a1f1|m3
r1b2rk1/pp1pnppp/2n1p1q1/3pN3/3P4/4B3/PPPQPPPP/1K1R1B1R b - -|d7d6 e5g6|t
2r1kb1r/pp2p1pp/2pq4/8/3Pp3/4Pb2/PPP1QP1P/R1BR2K1 w k -|e2d2 d6g6 g1f1 g6g2 f1e1 g2g1|m3
2r4k/p4p1p/4pp2/8/4q3/8/5P2/2r1RKR1 w - -|g1g8 c8g8 e1c1 e4d3 f1e1 g8g1|m3
1r1q1rk1/pQnn2pp/4p3/3p4/3P2N1/2P5/PP2PPPP/R3KB1R w KQ -|a1d1 b8b7|t
r5k1/1p3ppp/3p1b2/8/p2n3P/8/1P2rPPR/5K2 w - -|f2f4 a8c8 f4f5 c8c1|m2
8/1ppnk1pp/5r2/p2P1P2/P7/8/3r2bP/3qNK1R w - -|f1g1 d1e1|m1
6k1/1pq5/8/p1p5/P5PB/7P/2n2P1K/4q3 w - -|f2f4 c7f4 h4g3 f4g3|m2
r3kb1r/1pp5/2n1pn1p/1p2p3/4P2P/2Pq1P1p/P7/R1K5 w kq -|c1b2 f8a3 b2b3 c6d4|m2
rnbqkb1r/ppp2pp1/3p1n1p/4p1B1/8/3PP3/PPP2PPP/RN1QKBNR w KQkq -|g2g4 h6g5|t
3Q4/kpp5/pr2p3/3p4/3B2p1/P3P1P1/1PP3P1/2R1R1K1 b - -|c7c5 d4c5 a6a5 d8b6 a7a8 b6a7|m3
r3kb2/1pp2pp1/p4n1B/2q1p2p/2N1P3/3P4/PPP1bP1P/R2QK2R w KQq -|c4e3 e2d1|t
r3k2r/p4ppp/1p1bp3/1bp5/5P2/4P3/PPP3PP/R1BN1RK1 w kq -|g1h1 b5f1|t
1k2r3/1rpQP3/2R5/8/p7/8/P4PP1/4R1K1 b - -|b7b3 d7c7 b8a8 c6a6|m2
5rk1/1p4R1/p3N3/6N1/8/8/PPP2PP1/5RK1 b - -|g8h8 f1d1 f8f6 d1d8 f6f8 d8f8|m3
r6k/1R4pp/3pB3/p4pP1/P3p3/2B5/1PP2P1P/4R1K1 b - -|a8g8 c3g7 g8g7 b7b8 g7g8 b8g8|m3
2rq1kr1/p4p1p/1p6/5p2/1n1B4/6P1/PP3P1P/1R1KR3 w - -|a2a4 d8d4 d1e2 d4d3|m2
8/8/8/8/3PK2P/8/4Q3/7k b - -|h1g1 e4f3 g1h1 e2g2|m2
r7/pp6/7p/1p1pk1K1/5r1P/8/8/8 w - -|g5h6 e5f6 h6h7 f4h4|m2
1b6/pB4pk/R7/7p/3Pp2Q/5b2/2PB1P2/4K3 b - -|f3g2 h4h5 h7g8 b7d5 g8f8 h5f7|m3
6k1/p2r1ppp/8/2p1B3/2P1nP2/7P/2P4K/5r2 w - -|h2g2 f1f2 g2g1 d7d1|m2
2br2k1/p7/4p2p/2p5/Pq4P1/8/4NKP1/2b2B1R w - -|e2c1 b4f4 f2e2 d8d2 e2e1 f4f2|m3
8/8/8/2r5/5K1p/2k4P/R7/5q2 w - -|f4e4 f1f5 e4e3 c5e5|m2
2k5/2p5/1p5p/4nnp1/P2b4/3r4/4K3/7R w - -|h1a1 f5g3 e2e1 e5f3|m2
5b1r/p4ppp/3r1k2/1p3p2/7P/nPQ5/P4PP1/4R1K1 b - -|f6g6 c3g3 g6f6 g3g5|m2
r2k1b1r/pp4pp/2p1n3/Q7/2q1n3/3N3P/PPP2PP1/R3K2R b KQ -|d8d7 d3e5 d7c8 e5c4|t
3r1b1r/p3k1pp/3pp3/2p5/3Q1P2/8/PPPKP3/R7 w - c6|d2c3 c5d4|t
1r4kr/pp3p1p/6b1/3p4/3p2qP/8/P4P2/6KR w - -|g1f1 g6d3 f1e1 g4e2|m2
2r5/pk3ppp/3pp3/3p4/3P1P2/P7/1P3KPP/2R5 w - -|a3a4 c8c1|t
2r1k3/1pp4r/p2pp3/3p2B1/3n1PP1/2N5/PP3R2/2q3K1 w - -|g1g2 c1h1 g2g3 h7h3|m2
8/8/3Q4/8/4K3/8/4k3/8 b - -|e2f2 d6h2 f2e1 e4e3 e1d1 h2d2|m3
k5r1/5p1p/Q6n/8/3B2p1/2P5/2P2PPP/5KNR b - -|a8b8 d4e5|m1
4rb2/1p1b2pp/p7/3kB1N1/3P4/4P3/PPPQ2PP/R4RK1 b - -|h7h6 d2a5 b7b5 e3e4 d5c6 a5a6|m3
r4rk1/ppp3pp/4b3/8/2PpP1p1/b2B3q/PP1P1P2/R1BQ1RK1 w - -|d1f3 g4f3 c4c5 h3g2|m2
r1bqkb1r/ppp2ppp/4p3/3pP3/3n2n1/3P4/PPPN1PPP/R1BQKB1R w KQkq -|d1g4 d4c2 e1d1 c2a1|t
r1b1k2r/pppp1pp1/7p/3Pp3/2PbP3/q2K4/P5PP/2RQ1B1R w kq -|d3c2 a3c3 c2b1 c3b2|m2
3rkb1r/pQpNpppp/2B2n2/8/4p3/8/PPPP1PqP/R1B1K1NR b KQk -|f6d7 c6e4|t
2b5/rpp3rk/3qp3/pB6/2PP1n2/6P1/PP3PQ1/4RRK1 w - -|g1h1 f4g2|t
3Q4/p7/4pk2/3P4/5P2/3P3P/r4PP1/2R3K1 b - -|f6g7 c1c7 g7g6 d8g5|m2
r3kbnr/p4ppp/3pb3/2p3B1/3qPK2/P2n4/4BPPP/7R w - -|e2d3 d4f2|m1
8/6pp/2Pr4/p3k2B/4P3/3n4/1r6/3K4 w - -|c6c7 d6c6 c7c8q c6c8 h5g6 c8c1|m3
k7/8/pQ6/Bp3p2/3R1P2/PP5P/5K1P/7R b - -|b5b4 d4d8|m1
r1b3k1/pp1p4/2p5/2P2Q2/2q5/8/P1P2PPP/4R1KR b - -|c4d4 f5g6 g8f8 e1e8|m2
3q3k/1pp4p/2b1pn2/8/1Q2Np2/P2B1P2/1PP5/2KR2R1 b - -|d8a8 e4f6 a8b8 b4e7 b8a8 e7g7|m3
4r1k1/pp3ppp/3Bb3/4p3/4PP2/3R4/2r3PP/q3KB1R w - -|d3d1 a1c3 d1d2 c3d2|m2
6k1/p5p1/8/1r5p/2K5/P3P1P1/1P3r2/2R3R1 b - -|f2h2 c4b5|t
4r1k1/2p4p/p4p2/1p1b2p1/1b1P2P1/5K2/2r5/B7 w - -|f3g3 e8e3|m1
6k1/1p3ppp/4r3/2p1P3/1b6/6PP/3rBK2/3q4 w - -|g3g4 d1e2 f2g3 e2f2|m2
2r3k1/1p3pp1/p6p/3p4/P3nPP1/4P2R/3r4/3K4 w - -|d1e1 c8c1|m1
r2q1rk1/2pb2pp/1pp1p3/p3Pp2/1QPP3N/7P/P1P2PP1/R4RK1 w - -|b4b3 d8h4|t
2k5/2p3R1/8/1B1pN2p/1B2b3/2K1P3/P1P2P1P/8 b - -|h5h4 b5a6 c8b8 e5c6 b8a8 g7g8|m3
r1bqkb1r/ppp1pppp/2n2n2/3p4/3N4/2N5/PPPPPPPP/R1BQKB1R w KQkq -|h1g1 c6d4|t
1rb5/pp3N1p/1k6/1p3pp1/1R1P4/8/P3QPPP/4K2R b K -|g5g4 e2b5 b6c7 b4c4|m2
4r3/7p/5k2/1b1p4/8/4r3/1p3K2/8 w - -|f2g1 e3e2 g1f1 b2b1q|m2
8/8/8/3P1pBk/7P/2R2Q2/6r1/4K3 b - -|g2g4 c3c6 f5f4 c6h6|m2
r2qkb1r/ppp1pppp/2N1n3/3pP3/6b1/3P4/PPPQNPPP/R3KB1R b KQkq -|g4h5 c6d8|t
4r1k1/p1p2p2/8/2P1bp2/4n2q/8/P5P1/1R1R3K w - -|h1g1 e5h2 g1f1 h4f2|m2
3k4/pp1r4/4Q3/3P4/3N4/4P3/P1P3PP/R4RK1 b - -|d8c8 f1f8 c8c7 d4b5|m2
2Q5/k1R3p1/1r6/6p1/5p2/Pp5Q/1P3PPP/5RK1 b - -|b6b7 c8b7|m1
8/6p1/3k4/3p4/8/4K2q/8/6r1 w - -|e3f2 g1g2 f2e1 h3h1|m2
7k/B4Rp1/6Q1/7p/1P3p2/3P1K2/6PP/8 b - b3|h8g8 g6g7|m1
1R6/2pb1ppk/p7/2p2P2/2pq2Pp/PP5P/3P4/1RB3K1 w - -|g1h2 d4f2 h2h1 d7c6|m2
2k2b1r/1pp2ppp/3r4/3pn3/4qP2/1N5b/PPP3P1/R1B2RK1 w - -|g2h3 d6g6 g1f2 g6g2|m2
r3k1r1/ppp1n1pp/4Q3/3N4/5P2/1P2P1P1/PP4P1/R1B1KBq1 b Q -|h7h5 e6e7|m1
3r4/R4ppk/p6p/1p5P/2b1Pn2/P5P1/1PP2P2/3K4 w - -|a7d7 d8d7 d1c1 f4e2 c1b1 d7d1|m3
4r3/Rk6/1P6/6rp/3Q1P2/5P1P/1PP3P1/5K2 b - -|b7b8 d4d6 b8c8 b6b7|m2
r1b3k1/pppp1ppp/8/8/8/3Pr3/PPP1q2P/R2K4 w - -|d1c1 e2e1|m1
8/5Rrp/8/1Q6/4pk2/6R1/5P2/6K1 b - -|g7f7 b5g5|m1
1k6/1p1R2pr/2r2b2/p1p1pB2/8/P3B2P/1PP2P2/6K1 b - -|c6a6 f5h7|t
k2r4/1R3Q2/p4P1p/5b2/8/5P2/P1P1K1PP/7R b - -|f5g6 b7a7 a8b8 f7c7|m2
r1bqk2r/p1p2ppp/2p1pn2/2bp4/3P4/2N1P3/PPP1BPPP/R1BQK2R b KQkq d3|g7g6 d4c5|t
2r3k1/p1p2ppp/2p1p3/4B2P/8/6K1/P2r4/3q4 w - -|a2a3 d2d3 g3f4 d1h5 e5d6 h5f5|m3
r1bqkbnr/pppp1ppp/2n5/4p3/5B2/2NP4/PPP1PPPP/R2QKBNR w KQkq -|f2f3 e5f4|t
4r3/5Qkp/p6p/2p5/2P1P3/4q2P/1P4PK/R4R2 b - -|g7h8 f7e8 h8g7 e8f7 g7h8 f7f8|m3
r1b1kb1r/ppp2ppp/2n5/3p4/4p3/2N1P2P/PPPPNPq1/R1BQK1R1 b Qkq -|c8f5 g1g2|t
5R2/1p2kQB1/p1b5/7p/P2P4/4P1P1/1PP2K1P/R7 b - -|e7d6 g7e5|m1
5rk1/2p2ppp/2n1b3/4b3/4P3/6PP/rBP1q2K/R7 w - -|h2g1 e6h3 g3g4 e2g2|m2
2r2rk1/ppp5/4PB1p/3P4/4P3/PB6/6PP/1K6 w - -|h2h3 f8f6|t
1k3r2/2N4p/8/3N1p2/8/P3P3/P2P1PPP/1R3RK1 b - -|b8a7 d5e7 f8e8 e7c6|m2
2rqkb1r/ppp2ppp/2np2n1/8/3BP1b1/2N5/PPP1NPPP/1R1QKB1R w Kk -|e2g1 g4d1|t
7r/pppk1ppp/4b3/1N6/1bp5/5K2/Pq2rP2/8 w - -|f3g3 b2f6 g3g2 f6f2 g2h1 e6d5|m3
r3kb2/p1p2p2/b3pn2/3q4/p2P4/5NP1/PP1P1PP1/R1B1K2R w KQq -|h1h2 d5e4 e1d1 a6d3 d4d5 e4e2|m3
1r3Rk1/p1R5/8/6pp/1p6/1Q3P1P/KPP4q/3r4 b - -|g8f8 b3f7|m1
7k/1N4pp/1r6/p7/3p2P1/P6P/P1P1r3/4K2R w - -|e1f1 e2c2 b7d8 b6b1|m2
1r2kb1r/p4pp1/4b2p/2p5/3B4/8/PPP1PPP1/3RKB1R w K -|h1h3 c5d4|t
r7/pkp1b1p1/8/3nR1p1/3P2P1/1P3q2/1P3P2/2R3K1 w - -|c1e1 a8h8 e5e6 h8h1|m2
1k5r/ppp2ppp/2n5/8/1bPp4/1P5P/qB1NrPP1/1RK4R w - -|d2f3 a2b3 c4c5 b3c2|m2
8/8/7P/k1QNK3/8/7P/7P/8 b - -|a5a6 c5b6|m1
r2qk2r/2p2ppp/1pPp1n2/p3p3/1Q2P1b1/2P1B3/PP3PPP/RN2KBNR w KQkq a6|f1a6 a5b4|t
8/1ppQ1k2/pb5p/4R3/7P/8/1Pr3P1/3K4 b - -|f7g6 h4h5 g6f6 d7e7|m2
r1r3k1/p5p1/7p/1p3p1P/3pn3/8/5PK1/1q6 w - -|f2f4 c8c2 g2f3 c2f2|m2
r1b1kb1r/ppp2ppp/2n1pn2/8/2Bq4/5N2/PPPNQ1PP/R1BK3R b kq -|f6h5 f3d4|t
r1bq3r/p4Rkp/2p1p2p/3pN3/1Q6/2P1P1P1/P1P3PP/R5K1 b - -|g7g8 b4f4 c8b7 f7g7 g8g7 f4f7|m3
r4b1r/pppk1ppp/n2pp3/8/3PN2q/8/PPP2PPP/R1BQ1RK1 w - -|d1d2 h4e4|t
8/5K2/p7/3k1q2/5p2/8/r7/8 w - -|f7g7 a2g2 g7h8 f5h5|m2
4Rrk1/2p2p2/7Q/3p4/P2P4/3r4/5PPP/4R1K1 b - -|d3h3 e8f8|m1
r5k1/5ppp/p3p3/3p2P1/3P4/8/Pqr3PP/4R1K1 w - -|g1h1 c2g2 g5g6 g2h2 h1g1 b2f2|m3
8/2K2p2/8/q5p1/3kr1P1/8/8/8 w - -|c7b7 e4e7 b7b8 a5d8|m2
r3kb1r/p1pqpppp/p3bn2/3pN3/3P1B2/4P3/PPPN1PPP/R2QK2R b KQkq -|e8d8 e5d7|t
1r3r2/Q7/1p1NN3/1k4p1/3P4/8/PPP2PPP/3R2K1 b - -|b5c6 d4d5 c6d6 a7c7|m2
3r3k/1p5p/8/2Np4/7K/5r2/1q6/2R3R1 w - -|c5e6 b2h2 h4g5 d8g8 e6g7 g8g7|m3
r1b1kb1r/ppp1nppp/2n5/4p3/2PqP3/1N1P4/PP3PPP/R1BQKB1R b KQkq -|c6d8 b3d4|t
6k1/pp1n2pp/8/P1pn1p2/3p1P1P/1P6/1q2r1P1/5RK1 w - -|g1h1 e2g2 a5a6 g2h2 h1g1 b2g2|m3
r1bqk2r/ppp2ppp/2nb4/8/P4B2/2P5/1P2NPPP/R2QKB1R w KQkq -|e2d4 d6f4|t
r3kb1r/pp3ppp/1pN2n2/4p3/8/7b/PPPPPPqP/R1BQKR2 w Qkq -|d2d4 f6e4 c6b8 g2f1|m2
rn1qkbnr/ppp2ppp/3p4/4pb2/5B2/3P1N2/PPP1PPPP/RN1QKB1R w KQkq e6|a2a3 e5f4|t
1R6/2p3pk/8/3q4/3n3p/K7/1P6/8 w - -|b8b5 d4c2 a3a4 d5a2|m2
4k3/2p4p/ppb1p3/2b5/2P1q3/P5P1/1P3PP1/R4RK1 w - -|f1b1 e4g2|m1
5rk1/ppp2ppp/8/8/Pn6/4qP2/KPP4P/R4B1n w - -|a2b1 e3e1|m1
2bQ2kr/pr1p3p/3ppp2/6p1/3P1N2/8/PPP1P2P/3RK2R b K -|g8g7 d8e7 g7g8 f4h5 a7a6 e7e8|m3
8/1p6/8/2k1Q2p/2P1pp1P/8/4KPP1/2R5 b - -|c5b6 e5d6 b6a7 c1a1|m2
7k/8/3p1B2/2p2pR1/R3rP2/8/P5P1/3K4 b - -|h8h7 a4a3 e4e1 d1e1 h7h6 a3h3|m3
r3kb1r/p1p1pppp/2p5/3q4/2PP2P1/4P3/PP3Pp1/R1BQK1R1 b Qkq c3|e8c8 c4d5|t
r1bqkbnr/ppp1pppp/8/2npN3/3P4/P7/1PP1PPPP/RNBQKB1R b KQkq d3|g8f6 d4c5|t
7r/2pk2p1/p1b5/2b2p2/4pP2/PP6/5RPK/3r4 w - -|h2g3 d1d6 f2d2 d6d2 a3a4 c5f2|m3
r1bQRrk1/pp4pp/3p2p1/3p4/3P4/2NP4/PP1K1nPP/R1B5 b - -|h7h6 e8f8 g8h7 f8h8|m2
2r3k1/7p/r7/7P/3B1pp1/8/7P/6K1 w - -|g1f2 a6a2 d4b2 a2b2 f2e1 c8c1|m3
2r1kbQ1/pp3pp1/2Pp4/4p3/8/8/PP1q3P/1K4R1 w - -|c6b7 d2c2 b1a1 c2c1 g1c1 c8c1|m3
1k6/p1p5/1pQ5/4B2p/4p1r1/4P3/PPP3P1/4R1K1 b - -|b6b5 c6c7 b8a8 c7b8|m2
1r1k1b1r/1p2ppp1/1B2qn2/p2pNb2/3P4/2Q1P2P/PPP2PP1/R3KB1R b KQ -|e6b6 e5f7 d8e8 f7h8|t
Q4k2/2B2p1p/2P2p2/2q1pP1N/2PpP3/P7/1P4PP/3R2KR b - -|f8e7 a8d8|m1
r1b2rk1/ppp2ppp/4p3/2Npn1q1/3P1P2/4P3/PPP1B1PP/R1B2RK1 b - f3|f8e8 f4g5|t
8/p1k1r1p1/8/6Kp/P6P/1P6/8/1r6 w - -|g5h5 b1g1 a4a5 e7e5|m2
5k2/3Qrppr/p2B4/2P4p/1P1N4/8/1P4PP/3R1BKR b - -|f7f5 d7e7 f8g8 e7e8|m2
r3k3/pp3pp1/1pN4r/4p2p/2PPn3/b3B2b/PP2PPqP/R2QK2R w Qq -|a1c1 g2h1|m1
r4rk1/ppp2p2/4b2p/4p3/2P1P1Pq/3P4/PP2nP2/R2R3K w - -|h1g2 e2f4 g2g1 h4h3 c4c5 f4e2|m3
r2qkb1r/ppp1pppp/2n2n2/3p1b2/2NP1B2/8/PPP1PPPP/R2QKBNR w KQkq -|a2a3 d5c4|t
1r1q1rk1/1pp1bppp/p1n1bn2/4P3/3pP3/N2B4/PPPPN1PP/R1BQ1RK1 b - -|b8a8 e5f6|t
2b1r1k1/1p6/p6p/3P1pN1/3Q4/3N3P/2P4K/6R1 b - -|h6g5 g1g5 g8f8 d4f6|m2
3r3r/2pkpp1p/2B4R/p3P1p1/Q7/1bN1BPP1/P5P1/2N1K3 b - -|d7c8 a4a5 d8d1 c3d1 c8b8 a5a8|m3
1k1q2r1/2p2p1p/2Q4n/1p2B3/3P2p1/2P5/2P2PPP/5KNR b - -|d8d4 c6c7 b8a8 e5d4 g8f8 c7a7|m3
r1qk3r/ppp3p1/1n1bQp2/4p3/3PBP2/4P3/PPP3PP/R1B2RK1 w - -|f1f2 c8e6|t
8/2p5/P1P5/1p2k3/5p2/P2K1P2/8/8 b - -|e5d5 a6a7|t
r1bq1rk1/ppppn1pp/n2N4/3Pp3/1PB2p2/P7/2PN2PP/R1BQK2R b KQ -|a6b4 d6c8|t
6k1/1p1r2b1/8/1p4p1/1P3pP1/2P4P/1P1B1P2/3R2K1 w - -|d2e3 d7d1|t
4kb1r/1p3p1p/2p1pn1p/1p6/3P4/8/r1P2PPP/q3NK1R w k -|c2c3 f6g4 c3c4 a2f2 f1g1 a1e1|m3
4b2r/5p1k/2p4p/2N5/2P1P1RR/8/7P/6K1 b - -|e8d7 c5d7 h8g8 d7f6 h7h8 g4g8|m3
r4k1r/pppb1ppp/3p4/1N1P4/8/3PP3/PP4P1/1R3RK1 w - -|g1h1 d7b5|t
5k2/5r2/p6B/3BQp1p/3N4/P5P1/1P2KP1P/7R b - -|f8g8 e5g7|m1
4r1k1/3R2pp/3Np3/4Q1B1/p7/P7/P1P3PP/6K1 b - -|h7h6 e5g7|m1
nk6/1p3p2/p7/B2Q4/3R1P2/1P5P/P6P/5K1R b - -|b7b6 d5c6 b8a7 d4d8 a8c7 c6c7|m3
r1bqkbnr/ppp2ppp/2npp3/3N4/3P4/8/PPP1PPPP/R1BQKBNR w KQkq -|g1f3 e6d5|t
r1bk1bnr/ppp1p1pp/8/4P3/3n4/5N2/PPP1NPPP/R1B1KB1R w KQ -|h2h4 d4c2 e1d1 c2a1|t
3r1rk1/p1p2ppp/4b3/1q2p3/1P2P3/4P2P/1KP5/2R4R w - -|b2a3 b5a6 a3b2 a6a2 b2c3 a2a3|m3
1r3k2/5Bpp/8/8/1Pp5/P3b2P/R5P1/3r1K1R w - -|f1e2 d1h1|t
1r6/6pk/7p/5p1P/2R5/5q2/1KP5/8 w - -|b2c1 f3e3 c1d1 b8b1|m2
8/6Q1/8/1K1PNk2/8/P7/P1P2PP1/3R4 b - -|f5f4 d1d4 f4f5 g2g4|m2
8/5pp1/2r1b1k1/3p1p2/5P1R/3Q3P/1PP3P1/3R2K1 b - -|c6d6 d3g3 g6f6 g3g5|m2
2r2k1r/p4p2/7p/4q3/8/7P/4K3/5R2 w - -|e2f3 c8c3 f3f2 e5h2 f2e1 c3c1|m3
8/4Q3/8/P4k2/3P3P/3P4/1P1B2P1/5RK1 b - -|f5g6 e7f7|m1
3r3k/8/p1p2Qpp/1p6/1P2PP2/7P/P1PN3P/R4KR1 b - -|h8g8 g1g6 g8h7 f6g7|m2
2r2rk1/p2P1p2/7Q/B4Pp1/3P4/7P/6P1/3R2K1 b - -|c8c2 f5f6 c2g2 g1g2 f8e8 d7e8q|m3
8/8/1p3qKp/7P/3b2p1/3k2P1/8/8 w - -|g6h7 f6g7|m1
6k1/pR6/7p/3p4/3P4/5q2/1P3r2/7K w - -|h1g1 f3g2|m1
7r/k1p5/2P5/1QB5/P7/7P/1nP2P1P/1R1R2K1 b - -|a7a8 b5b7|m1
r5k1/pp3ppp/4b3/8/2Bp1b2/p3r2P/5KP1/7R w - -|c4e6 f4g3 f2f1 e3e1|m2
rn2kb1r/ppp1pppp/5n2/3q4/2PP4/8/PP2NPPP/R1BQKB1R b KQkq c3|b7b5 c4d5|t
2k4r/pp4pp/2q5/2b5/2p2P2/4Q1P1/PP5P/RK3R2 w - -|f1e1 c5e3|t
r1bq3r/ppp2ppp/4k3/4Pn2/1P1Q4/4P1P1/P1P2PP1/RNB2RK1 w - -|b1a3 f5d4|t
7Q/p1p3p1/3q2k1/1P2p2p/8/2P2P1B/Pr4PP/R3K2R w - -|h8a8 d6d2 e1f1 d2f2|m2
8/8/1k6/1B1R1K2/2Pp4/P7/6P1/8 b - -|b6a5 d5d6 d4d3 d6a6|m2
8/7Q/3B2p1/5pk1/4P2P/P7/P5P1/5RK1 b - h3|g5f6 h7e7|m1
8/8/8/2k5/8/5b2/4q3/5K2 w - -|f1g1 e2g2|m1
1k6/6pp/Pp6/4p3/3r1p2/4nP2/1P5P/2R3KR w - -|c1a1 d4d2 a6a7 b8a8 b2b3 d2g2|m3
8/1Q6/8/8/k2K4/7P/5P2/8 b - -|a4a3 d4c3 a3a4 b7a6|m2
8/3Q4/6k1/8/2P5/3B2P1/1P6/R2K4 b - -|g6f6 a1a6 f6e5 d7g7|m2
r1bqkr2/ppp2p1N/2np3p/4p3/8/N1PP4/P1PQPPPP/3RKB1R b Kq -|f8h8 d2h6|t
1k5r/6Qp/7p/1BpPpP2/8/8/PPP2PPP/2KR3R b - -|h6h5 b5a6 b8a8 g7b7|m2
r1bqr1k1/ppp4p/2n1ppNB/3p4/4P1Q1/2PP4/P1P2PPP/2R1KB1R b K -|h7g6 g4g6 g8h8 g6g7|m2
5rk1/pp4pp/2bn4/4p3/8/Pp5P/2q2BP1/5RK1 w - -|h3h4 c2e4 h4h5 e4g2|m2
3r1r2/Qpk5/2p4p/8/4q1p1/6P1/PPP4P/RK1R4 w - -|a2a3 d8d1 b1a2 e4c4 b2b3 c4c2|m3
8/3k4/8/3K4/8/8/5Q2/1r2R3 b - -|b1b3 f2f7 d7c8 e1e8|m2
8/5k2/p7/P4R2/3P2Q1/8/1p4PP/7K b - -|f7e6 g4g6 e6d7 f5f7 d7c8 g6g8|m3
8/1p6/p1p1k3/2P2p1p/PP6/5KPP/3r1r2/8 w - -|f3e3 e6d5 a4a5 d5c4 b4b5 d2e2|m3
5Qk1/1p1b4/2p2R2/3p1p2/3P4/2N2q2/1PPB3P/2K4R b - -|g8h7 f6h6|m1
6rk/p1Q2p1p/8/1p1P4/8/3B3P/2P2PP1/2K3R1 b - -|g8e8 c7f7 e8e1 g1e1 a7a6 f7f8|m3
6Q1/p7/5pk1/2q2Np1/3p4/3B4/PPP2PPP/R4RK1 b - -|g6h5 d3e2 g5g4 g8g4|m2
3rk2r/2p2ppp/1pPp1N2/3b2n1/8/2P5/1P2BPPP/1R2K2R b Kk -|e8e7 f6d5|t
7Q/2Rbkp1p/1p6/8/1P2P3/7P/P4PP1/3R2K1 b - -|e7e6 c7d7 f7f6 h8e8|m2
5kr1/3Q3p/1r2p3/1p6/pBp1B3/8/PPP2PPP/3R1RK1 b - -|b6d6 b4d6|m1
r3r1k1/1pp4p/p3p3/3pN3/1P1P4/3QP2P/1P3P2/1K5R b - -|h7h5 d3g6 g8f8 g6f7|m2
7k/ppp3pp/3bB1p1/1b2p3/4p2P/4P3/Pr3rP1/R2R2K1 w - -|g2g4 f2g2 g1h1 g2h2 h1g1 b2g2|m3
3k4/p2b4/5b2/3q4/5p2/5P2/P1PKp1PP/R7 w - -|d2e1 f6c3 e1e2 d7b5 e2f2 d5c5|m3
r6Q/1pp2p1p/1pnk4/5bp1/4p1P1/P3NP2/1P5P/2KR1B1R b - -|d6e7 e3f5 e7e6 f1c4|m2
7k/pR3p2/7Q/B4P2/3P4/7P/2r3P1/4K3 b - -|h8g8 b7b8 c2c8 b8c8|m2
2k4r/p1p4p/3bQ3/4p1p1/4P3/6P1/P5KP/1R6 b - -|c8d8 b1b8|m1
8/6pp/2K1k3/5bP1/1p2p3/8/1Q6/8 b - -|f5g4 b2g7 h7h6 g7f6|m2
r1bqk1nr/pppn1ppp/4p3/3p4/3P4/b1N1B3/PPP1PPPP/2RQKBNR w Kkq -|c3b1 a3b2|t
r6k/pp1N1R2/5Q1B/1B1p3p/8/1P6/1P2KP1P/8 b - -|h8g8 f6g7|m1
r3r1k1/ppp4p/6p1/1P1pp3/8/8/1PPK2qP/1R6 w - -|d2e1 e8f8 b5b6 f8f1|m2
8/kp2b3/p1n1Q3/8/4b3/4r3/P1P2PqP/R3K3 w - -|e1d2 g2f2 d2c1 f2c2|m2
r1b2rk1/ppQ1qp2/3n1n1p/3p4/7p/3P4/PP1K1PPP/2R2B1R b - -|d5d4 c7e7|t
8/4kp1p/6r1/p3K3/8/8/1r6/8 w - -|e5f5 b2b4 f5e5 g6g5|m2
3rr1k1/ppp2p1p/2p5/5bp1/3P2q1/1PP5/P2b2P1/R1K2B1R w - -|c1d2 g4e4 a1c1 e4e3 d2d1 e3e1|m3
Q4b1r/3kpppp/p1P2n2/8/P2P4/2N5/2b2PPP/R1B2RK1 b - -|d7c7 a8b7 c7d6 b7c8 h8g8 c1a3|m3
7k/4RppB/1p6/1n6/5B2/7P/1PP2PP1/3Q2K1 b - -|g7g5 e7f7 b5a7 f4e5|m2
4r2k/2pr4/1p6/3R2R1/3P4/6P1/P1K2n1P/8 b - -|b6b5 d5d7|t
3r1rk1/p5pp/8/p1R2p2/5P1P/2P1P3/6PR/1q2K3 w - -|e1e2 b1d1 e2f2 d8d2 f2g3 d1g4|m3
5r1k/ppp3p1/6Bp/8/2QP1bb1/2P5/P1P2r2/1K2R2R b - -|f8g8 c4g8 h8g8 e1e8|m2
5k2/pp4p1/2pb1n2/8/3PB3/P3P3/1P2KPP1/2R1r3 w - -|e2d3 e1c1|t
6k1/R7/2p3pp/5b2/P1Pp4/8/1P1R3Q/2K5 b - -|f5c8 h2b8 g8f8 b8c8|m2
rnbqk2r/pppp1ppp/4pn2/1Nb5/3P4/5N2/PPP1PPPP/R1BQKB1R b KQkq d3|e8f8 d4c5|t
5bk1/1p1R3B/2n1R2p/p3P3/P1P5/4B3/1P4N1/6K1 b - -|g8h8 e6e8 c6e7 d7e7 b7b6 e8f8|m3
1k6/8/1PR1N3/3P4/4R1P1/8/1rP3K1/8 b - -|b8b7 e6c5 b7a8 c6c8|m2
2rk1bnr/p1p1pppp/4q3/1Q2N3/2pP4/P3P3/1PPK2PP/R1B4n w - -|e5c6 d8e8|t
3Q4/p5kp/8/1p1p4/P4P2/2BBP3/1PP3rP/R2K3R b - -|g7f7 d8d7 f7f8 c3b4 f8g8 d7h7|m3
r3kb1r/ppp1nppp/5q2/4K3/8/8/PPnP1PPP/RNBQ3R w kq -|e5e4 f6f5|m1
2bq1k2/1p1pRp1r/p1pQ1p1p/3N4/8/8/PPP2KPP/R4B2 b - -|h7h8 e7d7 d8e7 d6e7 f8g8 e7f7|m3
6Rr/1p2R2p/7k/3p2p1/8/3B1P2/PPP2P1P/2K5 b - -|g5g4 e7e6 h6h5 f3g4 h5h4 e6h6|m3
4rk2/1RQ3p1/5p1r/4p3/4P3/3P4/P1P2PP1/5RK1 b - -|h6h1 g1h1 e8e7 c7e7 f8g8 e7g7|m3
5rkr/1R3p2/8/6Q1/6p1/8/1P3P2/6K1 b - -|g8h7 b7b6 f7f6 b6b7 f8f7 b7f7|m3
8/k1r5/pp6/3Q4/P6P/8/1P3Q2/7K b - a3|c7c5 f2f7 a7b8 f7b7|m2
r2qk1nr/ppp2ppp/2bN4/4p2Q/4P3/3P4/PPPB1PPP/R3KB1R b KQkq -|e8e7 h5f7 e7d6 d2b4|m2
2rqkbnr/ppp1pppp/8/3pNb2/1n1P1B2/2N5/PPP1PPPP/R2QKB1R w KQk -|f4c1 b4c2|t
3rkb1r/ppp2ppp/8/5b2/NPp2q2/5P2/P1PP1P2/1RBK4 w k -|b1b2 f4f3 d1e1 f5g4 a4b6 f3e2|m3
r3kb1r/pppqpppp/2n1bn2/3pN3/1P1P4/2NBP3/P1P2PPP/R1BQ1RK1 b kq -|f6g4 e5d7|t
8/1pp1q3/p3k3/4p3/1Pn1b1K1/8/8/8 w - -|g4g3 e7g5 g3h3 b7b5 h3h2 g5g2|m3
6Q1/3N4/1R5k/8/7P/p2K4/5P2/8 b - -|h6h5 g8g5|m1
r5k1/2p3bp/p4p2/1p4p1/1P1P4/5KP1/bB5r/8 w - -|b2c3 a2d5 f3g4 d5e4 d4d5 h7h5|m3
8/5p1p/p4k2/1b2p3/1R2P3/PK6/8/8 b - -|b5c6 b4b6 f6g5 b6c6|t
1k5r/p1p3bp/3p4/1Q6/2N2p2/8/P5PP/5KR1 b - -|b8a8 c4a5 h8b8 b5c6 b8b7 c6b7|m3
8/3Q1p1k/3N2p1/1p2p1B1/8/7P/PnP2PP1/R4KR1 b - -|b2c4 d7f7 h7h8 g5f6|m2
5b1k/3R2pp/p3P3/4q3/2p3P1/KB5P/P1P2r2/8 w - -|d7e7 f8e7 a3a4 e5b5|m2
2b3qr/3pkppp/1B1Q4/pp2p3/1P2N3/3P4/PP3PPP/R3KB1R b KQ -|e7e8 d6e5 e8f8 b6c5 d7d6 c5d6|m3
4k1Q1/2prb3/p4P2/2p5/1P1P4/P7/2P5/3R1K2 b - -|e7f8 d1e1 d7e7 e1e7 e8d8 g8f8|m3
3r4/4kp1p/p7/1pn5/7q/P7/2PKP3/2RQ1BN1 w - -|d2c3 c5a4 c3b3 h4c4|m2
r7/1Q1R3p/k5p1/8/2P5/p2B4/P1P2PPP/5RK1 b - -|a6a5 b7b5|m1
3r2k1/1pp2p2/4np2/p1P3p1/2R3P1/P6P/1P5K/R1B1r3 w - -|a3a4 e1e2 h2g3 d8d3 c1e3 d3e3|m3
4r2r/pp2nk1p/8/3b4/6P1/P1P4P/2P2PB1/R4RK1 b - -|e7g8 g2d5|t
r1bqk1nr/pppp1pp1/2n4p/4p3/7N/2PP4/P1P1PPPP/R1BQKB1R w KQkq -|c1e3 d8h4|t
r3r3/1p3pkp/3b4/p2p4/2nPn1b1/2P1P1PP/5q2/7K w - -|h3g4 e4g3|m1
rn1qkb1r/ppp1pppp/2N1bn2/3p4/8/2N5/PPPPPPPP/R1BQKB1R b KQkq -|h8g8 c6d8|t
5r1k/Q6R/p7/4pP2/4P2p/8/P3R1PP/7K b - -|h8g8 a7g7|m1
8/p5k1/1p6/4p2p/7P/5rP1/P3K1R1/8 b - -|g7h8 e2f3|t
6k1/1p3p1p/6p1/3rp3/4P2q/2P2P2/5rPP/4KBR1 w - -|e4d5 f2g2 e1d1 h4a4 d1c1 a4a1|m3
rbb1k2r/1p3ppp/p1p1p3/8/3PpPn1/N1P1P1n1/PP1K2q1/R1B5 w kq -|d2d1 g2e2|m1
r1k5/ppp2p2/5n2/4P3/8/1P1b4/P2K1PPP/R2R4 b - -|d3a6 e5f6|t
rk5r/pp5p/6p1/3N1p2/2Nb1P2/3P4/PP6/R1BRK1q1 w - -|e1e2 g1f2|m1
5R2/7p/1p3k2/2bQ4/6p1/8/P1P3rP/R3K3 b - -|f6g6 d5e6 g6g5 f8f5 g5h4 e6h6|m3
5b1r/Qpk3pp/8/1p1B4/5PP1/P3B3/2P4P/R1K3R1 b - -|h7h5 a7b7 c7d8 e3b6 d8e8 b7f7|m3
r4r2/p3k1p1/2pNp2p/q1N2p2/1pPP1B2/3Q4/PP3PPP/4RRK1 b - -|a5a2 e1e6 e7d8 d6b7 d8c8 e6c6|m3
4rk1r/1p3n1p/4P3/R7/8/1P6/4Q3/4KR2 b - -|b7b6 f1f7 f8g8 a5g5|m2
r1b1k2r/ppp1q1bp/3p2p1/3B4/5Q2/2N2n2/PPnP1PPP/1RB2K1R w kq -|g2f3 c8h3 f1g1 e7e1|m2
1k3r1r/2p1bppp/2Q5/4Pb2/4n3/4B3/PPP2PPP/R4RK1 b - -|f8c8 c6b5 b8a8 b5a6 a8b8 a6a7|m3
r5rk/pb3Qpp/1p2B3/8/4p3/7N/PPP2PPP/2K2R1R b - -|b7a6 h3g5 a8c8 f7g8 c8g8 g5f7|m3
r1br2k1/1p1p1p1p/p2B2n1/3Np3/4P3/5P2/PPPQNP1P/R1R3K1 b - -|g6e7 d5e7 g8f8 d2g5 a8b8 g5g8|m3
1r3k1r/ppp3b1/7p/1qP5/1nR2P2/1P2P3/P7/1K3r2 w - -|c4c1 b5d3|m1
4k2r/1rp2ppp/5q2/1pP5/4pn1K/2N2P1b/PBP2R1P/7R w - -|h4g3 f6g5|m1
r7/3Q3p/b3R3/1kpR1p2/1p6/1P4P1/P1P3PP/6K1 b - -|b5a5 d7a4|m1
3r4/8/5k1p/1K3p2/5R2/8/2r5/8 w - -|f4f1 d8b8 b5a6 c2a2|m2
5rk1/pp3p1p/3p4/4r3/P1q5/8/4N2P/4RK2 w - -|e1d1 c4e2 f1g1 e5g5 g1h1 e2e4|m3
4R1k1/5pp1/8/4p1r1/3b2P1/1r1P4/5P2/2B2RK1 b - -|g8h7 c1g5|t
8/3nQ2k/8/4p1R1/3pP2P/P2P1P1P/2P5/6K1 b - -|h7h8 e7g7|m1
7r/p5p1/4k3/2p4p/P3K1n1/1Pr1b1B1/8/8 w - -|g3f4 e3c1 f4e3 h8f8 a4a5 c3e3|m3
2r2k1r/1p3ppp/1q6/8/3PPpbb/8/P1K1R1PP/3R4 w - -|c2d2 b6d4|m1
2r1k3/p1B2pp1/3K4/2r5/3p1P2/3P4/PP6/8 w - -|a2a4 c8c7 a4a5 c7c6|m2
5rk1/p4p1p/3p3b/5n2/5K2/P1P4P/1P3P2/3qr3 w - -|f4f5 d1f3|m1
6kr/1R4p1/4p2p/4P3/2p5/2BpP3/1P3PPP/3R2K1 b - -|g7g6 d1a1 g8f8 a1a8|m2
k3r3/6R1/R7/2p1p3/4N2p/4P3/PPP4P/7K b - -|a8b8 e4d6 e8e7 g7e7 c5c4 e7b7|m3
4rN2/pp1Q4/2kp1p1p/2p5/4P3/8/PP3PPP/R3KB1R b KQ -|c6b6 d7d6 b6a5 d6c5 b7b5 c5b5|m3
6k1/pr4pp/6p1/1pp1r3/2q5/8/4p1P1/R5K1 w - -|a1e1 c4f4 g2g3 f4g3 g1h1 e5h5|m3
r3kb2/p1p2p2/b3p3/8/p2P4/3q1NP1/PP1K1nPR/R1B5 w q -|d2e1 d3e2|m1
k3r3/2Q5/p3N3/1Pp1p3/8/P4BP1/6PP/2R1K2R b K -|e5e4 f3e4|m1
2R5/P7/4p3/1p2Pp1k/1P1P1K2/1P6/6P1/8 b - -|h5g6 a7a8q g6g7 f4g5 g7f7 a8a7|m3
2rk1b1r/1p2p1pp/8/Q4p2/8/1P2P3/1PP3P1/R1BN2K1 b - -|c8c7 a5d5 d8e8 a1a8 c7c8 a8c8|m3
r3k2r/pp4pp/B1p2n1b/3pP3/6bP/PN6/1PP1KP2/R2Q3q w kq -|f2f3 h1f3 e2e1 f3h1 a6f1 h1h4|m3
r2qk2r/ppp2ppp/2nb1n2/1N1p4/5Q2/4P3/PPP2PPP/R1B2KNR w kq -|g1h3 d6f4|t
4k1r1/pp6/2p1N2R/3P3Q/5p2/P7/1P4P1/R1B1K3 b Q -|e8e7 h6h7 g8g7 h7g7 e7d6 c1f4|m3
3rr3/pk3p1B/1p6/8/5B2/8/PP1K1n1P/n7 w - -|h7d3 d8d3 d2c1 e8e1|m2
r1k5/3Q3p/p3p3/1pB5/4P3/2P5/b1P2PpP/2KR2R1 b - -|c8b8 c5d6|m1
6k1/p1p2rp1/1b1p4/3Qp1r1/2P1P3/1P2P3/PB1KN3/R4R2 b - -|b6d4 d5f7 g8h8 f1h1 g5h5 h1h5|m3
2r2k2/ppp2ppp/8/4Pn2/8/3P3P/q5P1/n4BKR w - -|g2g4 f5h4 f1e2 a2e2 e5e6 h4f3|m3
1k1r3r/p1p2Qp1/2p2qn1/3p2bp/3P4/N3P2P/PPP2P2/R1B2RK1 w - -|f1d1 f6f7|t
3rk3/ppp1bp1p/8/2n3r1/2P4P/4P3/PP3P2/3bK1Nq w - -|h4g5 h1g1|m1
r2r2k1/1pp1nppp/1p1qb2n/4P3/1P6/P2Q1N1P/5PP1/3RKB1R b K -|d8b8 e5d6|t
1r6/2p5/5Q1k/7N/1PP5/P7/4rPPK/R1R5 b - -|h6h5 g2g4 h5g4 c1g1 g4h5 f6g5|m3
r2k4/1pp5/1p4p1/4q3/2b4P/2P2P2/7r/5R1K w - -|h1g1 e5g3|m1
rkb2b1r/1pp1pppp/pq3n2/3p4/3NPP2/2NPB3/PPP3PP/R2Q1RK1 w - -|d4f3 b6e3|t
1r1k1bnr/QP5p/3p1p2/1B4p1/1P2Pp2/2N5/1PP2PPP/R3K2R b KQ -|b8b7 a7b7 f8e7 b7b8|m2
4k3/5R1p/4pn2/1N1pN1p1/1p6/4PP1P/1PP3P1/6K1 b - -|f6g8 b5d6 e8d8 f7d7|m2
r1bqkb1r/ppp1pppp/5n2/3p4/1n1P4/3QBN2/PPP1PPPP/RN2KB1R w KQkq -|e1d1 b4d3|t
r1b1k2r/1ppnnppp/p7/3pp3/5Q2/1N6/P1P3PP/R1K2B1R w kq -|f1c4 e5f4|t
6k1/Q4p1p/4p1p1/8/4PB2/P2r1N2/P5PP/5RK1 b - -|f7f5 f4h6 d3d7 a7d7 g8h8 d7c8|m3
r1b5/pp1p4/4pQk1/2p1P1p1/2R5/P6P/1PP1BPP1/5RK1 b - -|g6h7 f6g5 a8b8 c4h4|m2
6k1/6pp/8/p2p4/7P/2r2R2/b4P1K/4q3 w - -|f3g3 e1f2 g3g2 f2h4 h2g1 c3c1|m3
6kr/2p2ppp/8/8/4q3/1Pb4P/2P5/1K3R1R w - -|h3h4 e4a8 h4h5 a8a1|m2
N7/1p1R1Q1p/p1p2bpk/8/2B2n1P/8/PPP3P1/1K5R b - -|f6g7 f7f4 g6g5 f4g5|m2
r3k2r/1Q4pp/8/1p2P3/1P6/3RP3/2P2P1P/5RK1 b - -|a8d8 d3d8 e8d8 f1a1 d8e8 a1a8|m3
8/8/8/3P4/8/P2K4/6k1/R6r w - -|d5d6 h1a1|t
8/p5r1/5p1p/5b1P/2Pk3K/3n4/2R5/8 w - -|c2h2 g7g4 h4h3 d3f4|m2
8/6k1/4B2R/8/5B2/P7/2P2P1P/6K1 b - -|g7f8 h6h7 f8e8 f4d6 e8d8 h7h8|m3
3r1rk1/ppp3pp/8/4p3/2P1P3/q1bK1PpP/P1R3B1/7R w - -|d3e2 a3d6 h1d1 d6d1 e2e3 d8d3|m3
8/7k/2R5/6R1/4N3/p3K1P1/P1p2PP1/8 b - -|c2c1q c6c1 h7h8 c1h1|m2
4r2k/r3PQRp/1pp4B/p1n2p2/P7/2P5/2PR1PKP/8 b - -|e8a8 g7h7|m1
4Q3/3R4/1P6/8/4k1pp/8/4KP1P/8 b - -|e4f4 d7d5 g4g3 e8a4|m2
1k6/1p4p1/4pb2/1pp5/7p/P6P/1Pr2rP1/1K4R1 w - -|b2b3 c2a2 a3a4 a2a1|m2
5r2/2pb1kp1/2n1p2p/5B2/2QP4/r3P3/2P2PPP/1K1R3R b - -|f8b8 b1c1|t
3qkb1r/2p1nppp/8/1r1p4/4pP2/2K1P3/PPP2P1P/R1B2R2 w k -|c1d2 d8d6 f4f5 d6f6|m2
r1q2r1k/pppb1pp1/8/2b4R/4B3/6N1/PPPP1PPP/R1BQ2K1 b - -|h8g8 h5h8 g8h8 d1h5 h8g8 h5h7|m3
r2k2nr/pppb1pQp/4p3/8/2B5/1PP2N2/1P3PPP/R4K1R b - -|d7c6 g7f8 c6e8 a1d1 d8c8 f8e8|m3
rq3r1k/pppb1p2/2n1pp1p/3pP3/3P1P2/P2B3Q/1PPK2PP/R1N4R b - -|c6d4 h3h6 h8g8 h6h7|m2
1k6/2pr2r1/Q7/2Pp2p1/3P4/4P2P/5PK1/8 b - -|d7d8 c5c6 d8c8 a6b7|m2
3r2k1/ppp2p2/5p2/2P3p1/2Rn4/P5P1/1P2r1KP/R1B5 w - -|g2h1 d4f3 c5c6 d8d1|m2
8/8/5k2/8/6B1/1K3P2/2P2r2/8 w - -|g4h3 f2f3 b3c4 f3h3|t
6R1/2p5/2k3p1/p4pbp/8/P2P1K2/2P5/8 b - -|g5h6 g8g6|t
r2r2k1/ppn3pp/3R4/4pBN1/2b1P3/6P1/PP2PK1P/R7 w - -|a1e1 d8d6|t
2kr1r2/1ppnRp2/8/p1qpQ3/8/P2P1P2/2P2PPP/3K1B1R w - -|e5a1 c5e7|t
4k2r/p1p1qpp1/8/3p3p/1r4bn/P2P4/1PP2PP1/1R2QK1R b k -|e8g8 e1e7|t
6k1/pp5p/8/6p1/1P2P3/3q4/3rBKPP/8 w - -|f2g1 d3e2 b4b5 d2d1|m2
1k1r4/6p1/2r4p/1p2Pp2/7P/8/6P1/3R1RK1 b - -|f5f4 d1d8|t
4R1k1/ppp4p/6p1/1B6/3r1N2/2N5/PPP3P1/1K3R2 b - -|g8g7 f4e6 g7h6 f1h1 d4h4 h1h4|m3
1R6/p2R1k1p/q1n5/4p1P1/6Q1/2B5/PPP2P2/6K1 b - -|c6e7 g4f5 f7g7 d7e7|m2
r4b1r/p4ppp/2Q1k3/4P3/8/P3P1P1/5KPP/nNB2BR1 b - -|f8d6 c6d6 e6f5 e3e4 f5e4 f1d3|m3
6k1/pp3ppp/1r2b3/4Q3/8/P7/1KP5/6q1 w - -|e5b5 b6b5 b2c3 g1e3|m2
6kr/pppB2pp/8/2Pp4/1q1P1r2/6p1/6PP/3R1KR1 w - -|f1e2 f4e4 e2d3 b4c4 d3d2 e4e2|m3
4kb1r/2p2ppp/pp2q3/2P5/K2nP3/8/PP1r1p1P/1RR5 w k -|h2h4 e6a2 a4b4 a2b3|m2
8/p1pk2P1/7r/7P/4p1q1/2P1b3/7K/8 w - -|g7g8q h6h5|m1
r7/p1pp2pk/1p5p/2b5/P7/8/4q1PK/3R4 w - -|d1d6 c5d6 h2h3 e2h5|m2
8/1p6/4p3/r4P2/2kp2R1/6P1/2PK2P1/q7 w - -|f5e6 a1c3 d2e2 c3e3 e2d1 a5a1|m3
2r2b1r/pp1k1ppp/7q/1N1p4/1n6/2Q3P1/PP2PP1P/R3KB1R w KQ -|c3b3 c8c1 a1c1 h6c1 b3d1 b4c2|m3
3r4/ppk2Qp1/2p5/2P1p3/P7/2P5/7P/1K1RR3 b - -|c7c8 d1d8 c8d8 e1e5 d8c8 e5e8|m3
5kr1/p1p1rppp/8/1Q4P1/8/PP6/P6P/R1B4K b - -|e7e1 h1g2|t
5k2/p1p2p1p/3p3P/2nPp3/P6q/1r6/2P2rP1/1KR4R w - -|b1a1 h4a4|m1
r4rk1/p1p3pp/4p3/4P3/2b2B2/6PK/1q5P/4b3 w - -|f4d2 b2d2 h3g4 d2d4 g4g5 f8f5|m3
3r1n2/ppp4p/2kp1P2/8/2Q1P3/2N3PB/PPP2K2/R7 b - -|c6b6 c4b5|m1
8/6p1/8/8/1bk5/3p3P/4K1P1/4Q3 w - -|e2e3 b4e1|t
2k4r/4b2p/B3p3/p1prp1p1/8/1QN1B3/P1P2PPP/R3K2R b KQ -|c8d8 b3b8 d8d7 a6b5|m2
8/8/7p/5kp1/P3p3/8/1B4Rr/5K2 b - -|e4e3 g2h2|t
3r1q1Q/1bNk2p1/2n1p2p/p2p1p2/P1pP2P1/4P2P/1PPB1P2/2RR2K1 w - -|b2b3 f8h8|t
2kr1b1r/p6p/1pp1Np2/8/5P2/P4nP1/1P5P/6K1 w - -|g1h1 d8d2 e6d8 d2h2|m2
8/2p5/2P5/1b1pk3/8/5K2/8/5q2 w - -|f3g4 f1g2 g4h5 e5f5 h5h6 g2g6|m3
4q2k/1Q6/2p4p/1p4PK/3b1r2/8/P7/6R1 w - -|g5g6 e8e5 h5h6 f4h4|m2
2R5/1R4pk/p3p3/4P3/3q4/6BP/5PP1/6K1 b - -|d4a1 g1h2|t
r1b1r1k1/ppp3pp/3p4/3n4/3Pp2P/3B1P2/PPPB2q1/1R2KR2 w - -|d2f4 e4d3 f4e5 g2e2|m2
r5k1/5p2/7p/7P/3Q4/3P4/2P5/1R4KR b - -|a8a2 b1b8 g8h7 b8h8|m2
3k3r/1QRn1ppp/4p1q1/p3P3/3P2P1/P3B2P/P4P2/6K1 b - -|d8e7 c7d7 e7e8 b7c8|m2
5kr1/4p3/4p3/7p/5Q2/4P3/PP4PP/1K2RBR1 b - -|f8e8 f1b5 e8d8 f4b8|m2
8/8/8/8/4K3/8/3Q4/5k2 b - -|f1g1 e4f3 g1f1 d2f2|m2
3B4/2R2kp1/8/3R3p/4P3/np6/5PPP/6K1 b - -|f7e6 d8g5 g7g6 c7e7|m2
4k2r/p1p2p2/4r1pp/1p4b1/8/P3q1P1/2P4K/8 w k -|h2g2 e3e2 g2h3 e2f1 h3g4 f7f5|m3
3kr3/6pK/p6p/4p1b1/8/2q5/2P5/8 w - -|h7g7 c3c2 g7f7 c2h7|m2
5kr1/2R4R/p3Kp2/8/8/8/2P5/8 b - -|g8g6 c7c8|m1
1r1q1b2/2p1kpp1/2pp1np1/4p3/2P1P1b1/1P1P3r/P4P2/R1BQ1RK1 w - -|d1c2 g4f3 c4c5 h3h1|m2
r4rk1/p1p3pp/4p3/4b3/2bq2K1/6P1/7P/8 w - -|g4g5 f8f5|m1
r1bk3r/p4ppp/p7/2Pp2b1/8/2P5/P1q1KP1P/8 w - -|e2f1 c8h3 f1e1 h8e8|m2
B4k2/R7/3R4/p4b1p/2PP2p1/4P1P1/7P/K7 b - -|f8e8 a8c6 f5d7 d6d7 e8f8 a7a8|m3
r3kb1r/1pp1Bppp/p1n5/4P3/N1b3q1/5p2/PPP2PPP/R3Q1KR w kq -|g2g3 g4h3 e1f1 c4f1 e7d8 h3g2|m3
2k5/ppp3p1/4b1B1/6p1/1bP5/8/2Kr2PP/3n4 w - -|c2b3 d2b2 b3a4 e6d7|m2
4kb1r/2Q2Rp1/3pp2p/p1p3q1/2P1p3/7P/PPP3P1/R5K1 b - -|g5e3 g1h1 e3h3 g2h3 f8e7 c7e7|m3
1Q6/1p2k1p1/p7/3B2Kp/3P4/B6P/P1P2rP1/7R b - -|e7d7 b8d6 d7c8 d5e6|m2
3r1k2/1pp5/7Q/p2r4/6BR/2P2N2/PP3PP1/2KR4 b - -|f8e7 h6e6 e7f8 e6f6 f8e8 h4h8|m3
6kr/p1p2ppp/2p2n2/8/2P5/4NNP1/PK4PP/3QR3 b - -|g8f8 d1d8 f6e8 e3f5 f8g8 d8e8|m3
8/Q6k/1npBp2p/1b4p1/3Pp3/2P1P2P/P1P5/4R1K1 b - -|h7h8 d6e5 h8g8 a7g7|m2
4k1r1/1R4pp/p4n2/4Q3/3P1p2/R1p4P/2P2PP1/6K1 b - -|e8f8 e5e7|m1
1k1r4/p4pp1/1pp5/6P1/PP2P3/2N4r/1P4q1/RK6 w - -|b4b5 h3h2 c3e2 g2e2 b5c6 e2b2|m3
2krR3/ppp2Ppp/3b4/3B1Q2/3n2P1/3P4/PPP4P/1K5R b - -|c8b8 e8d8|m1
2r4k/rpp5/p1b1NQ1p/3p2p1/3P4/P3P3/1PP2PPP/R1K2B1R b - -|h8h7 f6g7|m1
rnb1k2r/ppp2ppp/8/2b1p3/4P1P1/5q2/PPP1NP1P/RN1QKB1R w KQkq -|h1g1 c5f2 e1d2 f3e3|m2
r3kb1r/ppp3pp/2q2p2/3P4/4p3/P1N1P3/1PP2PBP/R1B1K2R b KQkq -|f8d6 d5c6|t
1kr5/7p/p1r1p1p1/1P2P3/1Q3P2/4B1P1/1P5P/3R1R1K b - -|a6b5 b4b5 b8a8 d1a1 c6a6 a1a6|m3
r3kb1r/pp3ppp/2p2n2/3pqb2/1n1N4/2N5/PPPPBPPP/R1BQ2KR w kq -|g2g3 e5d4|t
4k3/rp2bp2/pq1p2rp/2p1P3/P2nP3/3P4/1P2KP1P/1R5R w - -|e2f1 b6b3 e5e6 b3d3 f1e1 d4f3|m3
r3qrk1/ppp1nppp/4p3/3pP3/Q7/P4N2/1PP1BPPP/R1B2RK1 w - -|c1f4 e8a4|t
5r2/2p2kbp/p1p5/3p1b2/P3P2P/5pP1/2P2q1K/8 w - -|h2h1 f2g2|m1
k5r1/pR6/Pb5p/8/8/1P1n1K1p/8/1r6 w - -|b7h7 b1e1 h7g7 g8g7 b3b4 e1e3|m3
5b1r/k1p3pp/2P5/4p3/P7/8/1r2K3/4R2q w - -|e2d1 h1d5 d1c1 d5d2|m2
r4rk1/5pp1/1P4p1/8/1qp4P/2n2p2/1b3P2/7K w - -|h4h5 b4d6 b6b7 a8a1|m2
8/k1p2r1p/p5p1/8/P2P1B2/1R3p2/1P1Q1P2/R5K1 b - -|g6g5 d2b4 a7a8 b4b7|m2
5rk1/R4p2/6Pp/3BB3/2p5/2p1p2P/P1P1P3/7K b - -|f8d8 d5f7 g8f8 g6g7|m2
r3k1r1/1pp2ppp/p3p3/1b6/1P5P/4n3/K5P1/2q2B1R w q -|h1g1 e3c4 h4h5 c1b2|m2
1k6/8/pn1Q4/Bp3p2/1R3P2/PP5P/7P/5K1R b - -|b8c8 a5b6 c8b7 d6c7 b7a8 c7c8|m3
r3k3/ppp3p1/n3bp2/1P4pr/3qN3/6Q1/P1PKPPPP/R4B1R w q -|g3d3 d4a1|t
r4rk1/p1p3pp/b3p3/4P3/3P1B2/3K2P1/1q1b3P/2R1R3 w - -|c1c4 a6c4 d3c4 b2c2 c4b5 a7a6|m3
r1b2rk1/p1ppqppp/8/1p1PP3/1bQ5/4B3/PPP2PPP/R3KB1R w KQ -|e1d1 b5c4|t
r5k1/5p2/1r1p3p/2pPp3/1Pn1P1P1/1RP4P/K5P1/1R6 w - -|b3a3 a8a3|m1
6k1/r5r1/2p4q/1p6/B1P5/p5Pb/P4PK1/8 w - -|g2g1 g7g3 f2g3 h6d2 a4b5 d2g2|m3
2k2b1r/5Qpp/p2p4/qp1Np3/8/7P/PP1B1PP1/R3K2R b - -|a5d8 f7a7 d8b6 d5b6 c8d8 a7d7|m3
2r2b1r/pppBpk1p/4N1p1/2p5/8/5Q2/PPP2PPP/R1B1K2R b KQ -|f7g8 e6d8 c8d8 d7e6 g8g7 f3f7|m3
r4b1r/ppk1n1pN/b1pPQ3/8/4p3/8/PPPP1PPP/R1B1K2R b KQ -|c7d8 h7f8 h8f8 e6e7 d8c8 e7c7|m3
2kbQ3/1p4p1/4N3/5p2/3Pp1b1/4P3/PPPB1KP1/R7 b - -|b7b6 e8c6 c8b8 e6d8 b8a7 c6b7|m3
7Q/4N1pp/1p1pk3/pp6/3P1P2/P7/1PP2PPP/4RK1R b - -|e6f7 h8g8 f7f6 g8f8|m2
k7/2p2B2/1pP3p1/4P2p/p7/4B3/2P3PP/6K1 b - -|b6b5 e5e6 a8b8 e6e7 b8a8 e7e8q|m3
8/k2n2b1/4b3/1pp5/5p2/5r2/p7/1K5R w - -|b1c2 f3f2 c2d3 e6f5|m2
5k1r/p6p/8/2P1p3/8/2P2Q2/PP3Pr1/1K1R1N1R b - -|f8e8 f3f6 h8g8 d1d8|m2
Q1bk1n1r/p1p4p/5B2/1p3p2/8/2N2N2/PPP2PPP/R4RK1 b - -|d8d7 f3e5 d7e8 a8c8|m2
r4rk1/pbp1q3/p1nb1n1N/3p2p1/3Pp3/4P2P/PPPN1P2/R1B1QRK1 b - -|g8g7 h6f5 g7g8 f5e7|t
1r3k2/p1p2pp1/2p5/3p1b2/1P1P1P2/P3P1p1/1KP1q3/6R1 w - -|g1g3 e2c2 b2a1 c2b1|m2
4r1k1/6pp/1Q3p2/p2Bp3/8/3P4/5PPP/2RK4 b - -|g8f8 b6d6 e8e7 c1c8|m2
7r/p6p/3R4/2P1pk2/8/2P2Q2/PP3P2/1K3N1R b - -|f5g5 h1h5|m1
8/6p1/7p/5q2/2k5/8/1K6/8 w - -|b2c1 c4c3 c1d1 f5f1|m2
r4rk1/ppp4p/3p2p1/2q1n1p1/4PP2/8/P5PP/3R2KR w - -|g1f1 f8f4 f1e2 c5f2|m2
r1k4r/p1p2pbp/2n4p/2N1p2P/6P1/2P5/PQ4P1/1K1R1B1R b - -|c6b4 f1a6 c8b8 c5d7|m2
8/7k/7Q/1p2P3/r3P3/8/PPP3PP/1RB2RK1 b - -|h7g8 f1f8|m1
8/4Q2p/6p1/3pnp1k/2b5/8/6P1/6K1 b - -|c4b3 e7e5|t
8/1R3Q2/8/2p4k/2P5/3p4/3r2P1/5KBq b - -|h5g4 f7g6 g4f4 g2g3 f4e5 b7e7|m3
3Q1R2/4k3/3n3p/5p2/2P5/8/6PP/4K3 b - -|e7e6 f8f6 e6e5 d8d6 e5e4 f6e6|m3
3R1b1r/1k6/p1Np2p1/3Bpp1p/1Q6/8/P3NPPP/R5K1 b - -|b7c7 b4b8|m1
5br1/6p1/1p2Q2p/1p1n1p2/8/P1Bk1N2/1P2bPPP/3RK3 b - -|e2d1 e6d5 d3c2 d5d1|m2
1r2k2r/p1p1bppp/n7/2p1p2P/8/2P2P2/qP3PP1/2KR3R w k -|d1f1 b8b2 h5h6 a2a1|m2
r1b3k1/ppp2ppp/5q2/3P4/2Pn1P2/P1QP4/4r1PP/R4K1R w - -|g2g3 c8h3 f1g1 d4f3|m2
q3k2r/p1p2ppp/4p3/3pNb2/3P4/2b1P3/P1rQ1PPP/2R1K2R w Kk -|c1c2 c3d2|t
r3k2r/pp2npbp/2qp4/2p1pb2/2N3B1/3PB3/PPP2PPP/R2Q1RK1 w kq -|d1b1 f5g4|t
5k1r/p4p2/7p/2r5/8/7P/5q1K/8 w - -|h2h1 c5c1|m1
r4rk1/1p3ppp/8/p2p1P2/1bnPn3/4P3/1qP3PP/3b2K1 w - -|f5f6 b2c2 f6g7 c2f2 g1h1 f2e1|m3
r1bq1rk1/pppp1pp1/2n2n1p/4p1B1/3PP3/2P2N2/P1P2PPP/R2QKB1R w KQ -|a1c1 h6g5|t
n1bn1b1r/pp1k1ppp/8/4p3/3pP3/3P1N2/qPPBQPPP/1RK2B1R w - -|c1d1 a2b1|t
1r4k1/1p5p/2P1pp2/1R1p4/5QpN/8/5PPP/4K3 b - -|h7h5 f4b8 g8g7 b5b7 g7h6 b8f4|m3
2rr4/pp1P1ppk/2p4p/8/1P4q1/PP6/3R4/1K6 w - -|d7c8q d8d2 c8h8 h7h8 b4b5 g4d1|m3
6k1/1p4pp/2b1p3/4q1p1/2pp3P/6r1/P1PQ2P1/3R2K1 w - -|d2d4 g3g2 g1f1 e5e2|m2
1rbqkb1r/ppp1pppp/2n5/3p4/2Q2B2/8/PPPNPPPP/R3KBNR w KQk d6|a1d1 d5c4|t
2RR3r/2P1N1pk/8/5p2/5P1p/PP3B1P/P5P1/1K6 b - -|h8f8 d8f8 g7g6 f8f7 h7h6 c8h8|m3
1rbqr1k1/p1p2ppp/4p3/1p6/2nP4/P1N1P3/PNPQ2PP/1K1R1B1R w - -|c3e4 c4d2|t
2b3k1/1p2Q3/4p1p1/5p1p/5P2/2R5/6KP/8 b - -|c8d7 e7d7 g8f8 c3c8|m2
4k2r/4bppp/p1Q5/8/3Bp3/1PN3P1/P1P4P/R4B1K b - -|e8d8 d4b6|m1
N1b2knr/pp3pp1/5q2/7p/2N5/Q7/PPP1PbPP/2KR1B1R b - -|f2c5 a3c5 f6d6 c5d6 f8e8 a8c7|m3
r4k1r/2p5/p1ppB1pp/4b3/4P3/2N3B1/PP3QPP/3R2K1 b - -|f8e8 f2f7 e8d8 f7d7|m2
2rqkb1r/p3pppp/3pb3/2p5/2pQPB2/2N2N2/PPP2PPP/R4RK1 w k c6|b2b3 c5d4|t
r4b1r/p1pk1ppp/Q1p1b2n/3pP3/8/4PN2/PPP2PqP/RNB1K2R w KQ -|h1f1 g2f3|t
rnb1kbnr/ppp2ppp/3pp3/6q1/3PP3/5N2/PPP2PPP/RN1QKB1R b KQkq -|e8e7 f3g5|t
r1b1k3/p1p4R/p3p1r1/3pN2Q/P2P4/8/2P2P2/R4K2 b - -|a6a5 h5g6 e8d8 g6g8|m2
8/8/7p/2k3p1/8/1K6/8/2r5 w - -|b3a4 c1c3 a4a5 c3a3|m2
4r1k1/pp3p1p/8/3p4/6b1/P2P4/PB1R1P1P/4K3 w - -|e1f1 g4h3 f1g1 e8e1|m2
1k2r3/1p3Rpp/2n5/p2p4/1b6/3P4/PP2KPPP/8 w - -|e2d1 e8e1 d1c2 c6d4|m2
r2k4/1pp1q3/1p4p1/4P3/7P/1bP2P2/3r4/1R4K1 w - -|g1f1 e7c5 e5e6 c5f2|m2
r1bq2kr/ppN4p/2pB1n2/n1Pp2p1/4p3/2P5/PPQ1PPPP/R3KB1R b KQ -|f6e8 c7a8|t
r2r3k/1pp3pp/p3Bn2/3P4/2PPp3/P7/1P3P1R/R2Q1K2 b - -|f6d7 h2h7 h8h7 d1h5|m2
2r1k3/p1p1B1r1/pn6/4Pp2/3P3p/PN3q1P/1P2p1P1/R2R2K1 w - -|g2g4 g7g4 h3g4 h4h3 e7d8 f3g2|m3
6kr/1ppq2p1/pb2p3/3pP2p/P5p1/R4P2/1PPr3P/5K2 w - -|f3g4 d7f7 a3f3 f7f3 f1e1 f3e2|m3
r3kb1r/ppp1qppp/2npb3/3P4/4p3/2PQBN2/PP3PPP/RN2KB1R w KQkq -|c3c4 e4d3|t
6r1/1P3Qpp/3p1p2/p1n3k1/4P3/5PP1/P1P2N2/R3K3 b - -|g8d8 f3f4 g5h6 f2g4|m2
1k6/ppp1p3/6r1/4b3/2Q1pP2/7q/P6P/5RK1 w - -|g1f2 g6g2 f2e1 h3e3 c4e2 e3e2|m3
r1b4r/pp1k1ppp/8/1p6/5b2/2PP4/PP1N2qP/R1Kn4 w - -|c1b1 g2d2 c3c4 d2d3|m2
3r3k/3RR3/6p1/8/5n2/8/1P4PP/6K1 b - -|d8f8 e7h7 h8g8 d7g7|m2
3Q4/pp6/1kp5/1Nb5/2b5/3p4/PPPB1PPP/R3K2R b KQ -|b6a6 d8a5|m1
2R1k3/1R2P3/p7/8/1P1P4/2B5/1PP4K/r7 b - -|e8f7 e7e8q f7f6 e8e5 f6g6 c8c6|m3
5Q2/P6k/6p1/5p1p/P2PpP1P/4B3/6P1/4R1K1 b - -|g6g5 f8f7 h7h8 a7a8q|m2
8/p6p/5p2/5K2/P1R5/3k4/7n/8 w - -|a4a5 d3c4|t
r7/p1p5/8/5Rk1/4Q1P1/3P4/P6P/4K3 b - -|g5h6 e4e6 h6g7 e6f7 g7h8 f5h5|m3
1r1r2k1/pp3pp1/2n5/7p/1bQ5/7P/P5P1/RK3R2 b - -|c6e5 c4b4|t
4kb1r/1p3p1p/2p1p2p/1p4P1/4q3/4nN2/r4PKP/7R w k -|g2g3 e4g4|m1
1rb2kn1/2N2p1r/4p2p/p2pQ3/5P2/5N2/1PP1BP1P/R3K1R1 b Q -|b8b4 e5d6 g8e7 d6d8|m2
1k1rr3/p1p3p1/7p/3p1Q2/6P1/1PR1p3/P4PR1/3K4 b - -|e3e2 d1e1|t
1r3k1r/p1p2ppp/8/4pP2/3p4/2p3PP/P7/1RK2R2 b - -|g7g5 b1b8 f8g7 f5f6|t
1r1k4/p1p3p1/8/3p1P2/3b4/6PP/PP5r/5K2 w - -|a2a3 b8b2 f5f6 b2b1|m2
r1bkr3/ppppnppp/2nb1q2/4p1B1/4P3/2NP1N2/PPP1BPPP/R2Q1RK1 b - -|a8b8 g5f6|t
4kb1r/ppp2ppp/4b3/8/1Pp5/2N1K3/PRr2P2/2q5 w k -|e3d4 c1d2 d4e5 f8d6 e5e4 d2d3|m3
3R4/p3n1kp/q7/4BQP1/8/8/PPP2P2/6K1 b - -|a6f6 f5f6|m1
6r1/1Q3kp1/p3p1pp/6B1/3PP3/2b2P1P/P6P/R4RK1 b - -|f7f8 b7e7|m1
4r3/p2b1p2/p3k3/4p1p1/3r4/2Kn4/8/8 w - -|c3b3 e8c8 b3a3 c8b8 a3a2 d4a4|m3
RkrQ4/8/8/8/P4P2/4B2P/2P2PP1/5RK1 b - -|b8a8 d8c8|m1
6kr/p1R3Rp/6pB/3p4/3P4/8/PPP2PPP/1K6 b - -|g8f8 c7c8|m1
6k1/2R5/1p1R4/pB6/6b1/8/P1P3P1/6K1 b - -|g4d7 d6d7 g8f8 c7c8|m2
rnbqk2r/pppp1ppp/4pn2/2b5/3PP3/5P2/PPP1N1PP/RNBQKB1R b KQkq d3|f6h5 d4c5|t
1r1qk2r/2pnp2p/p6p/3p4/1P6/1qb2P1P/4N1P1/2KR1B1R w k -|e2c3 b3c3 c1b1 b8b4 b1a2 c3b2|m3
1k6/3r2pp/8/p2BQP2/8/8/PPP2P1P/R2Kb1R1 b - -|d7c7 g1g7 b8a7 e5c7 a7a6 c7b7|m3
3r2k1/pppr2p1/1bn1pp1p/8/2P2P2/2B1P2P/PP2BP2/R2R2K1 b - -|d8c8 d1d7|t
1k2Q3/8/p3pbp1/1p6/8/P7/1PP2P1P/R2R2K1 b - -|f6d8 d1d7 b8a8 e8d8|m2
2k5/8/4Q3/3B3p/4P3/P2p4/P1r3PP/3R2K1 b - -|c8b8 e6b6 b8c8 d5e6|m2
2r5/1ppR1Bpk/p5Np/8/5B2/8/PPP2PPP/1K6 b - -|c8h8 g6h8 b7b6 f7g6 h7g8 d7d8|m3
r2qkbr1/ppp1pppp/8/3Pn3/1nP2Q2/3b4/PP1N1PPP/R1BK1BNR b q -|b7b6 f4e5|t
r1b2rk1/P1p2p1p/1p3n1p/8/3P4/5n2/3KBq1P/8 w - -|d2c1 f2e2 d4d5 c8f5 d5d6 e2d2|m3
2r3k1/5ppp/3b4/p4P2/6P1/P5rP/8/R5K1 w - -|g1h2 c8c2 h2h1 d6c5 f5f6 g3h3|m3
rnb3k1/ppp2p1p/3p1Pp1/3N4/4P3/6P1/PPP1N2Q/R3KB2 b Q -|b8a6 h2h6 a8b8 h6g7|m2
8/p1r1P3/k1p4R/1p4Q1/6p1/P3N3/RP2NPPP/6K1 b - -|c7e7 h6c6 a6b7 g5b5 b7a8 c6c8|m3
r4rk1/p1Pq1p1p/5n2/6p1/8/P4pP1/1PP2P1P/R1B2RK1 w - -|c1g5 d7h3 c7c8q h3g2|m2
r1b2rk1/ppp2ppp/8/3B4/8/3P2P1/P1P2P1P/2R2RK1 b - -|b7b5 d5a8|t
3r2k1/2N2ppp/1np5/8/p7/3q4/1P1B1PPP/2R1K2R w - -|c1c3 d3d2 e1f1 d2d1|m2
r2r4/pk3p1p/5bp1/6P1/P5q1/8/5PKP/8 w - -|g2f1 d8d1|m1
r1bq1rk1/pppn1ppp/3b4/3Pp1B1/8/3P1N2/PPP2PPP/R2QKB1R b KQ -|a7a6 g5d8|t
8/2p2p1p/p3p1p1/3P1k2/2Q2P2/4K3/4P1PP/7R b - -|e6d5 c4d5 f5f6 d5e5|m2
5Q2/8/6k1/3p1p2/p2R1P1p/P4K1P/6P1/4R3 b - -|g6h7 f8f7 h7h8 e1e8|m2
4Rk2/2p4p/p7/5NP1/1P3P2/7P/4R1K1/3r4 b - -|f8f7 e2e7 f7g6 f5h4 g6h5 e7h7|m3
1r5r/1ppQ1ppp/p3pk1n/1B2P1N1/7P/4K3/P1P2PP1/R6R b - -|f6e5 d7d4 e5f5 b5d3|m2
r4rk1/pR5p/8/8/1p1Pnp2/3qB2P/PP1N1PP1/3K3R w - -|b7b4 f4e3 d1c1 e3d2 c1d1 e4f2|m3
3k1b1r/1p3p1p/p1p1ppq1/7Q/8/4B3/PP3PPP/3R2K1 b - -|d8c7 h5a5 b7b6 a5b6 c7c8 d1d8|m3
2r1r1k1/2pq1pp1/2Q5/1P2p2p/4P3/3P1Bn1/P1P3P1/1K1R4 b - -|g3f5 c6d7|t
7k/5Rp1/6Q1/p6p/P7/2P5/K7/8 b - -|h8g8 g6g7|m1
r7/p3p1k1/Q5pp/3BN3/8/2P5/P1P2PPP/R1B1K2R b KQ -|a8h8 a6g6 g7f8 g6f7|m2
1r4k1/p5pr/p6p/3b3P/5P2/4q3/6KR/8 w - -|g2f1 b8b1|m1
3rk2r/pp3ppp/3Bb3/3q4/1P2p3/2P5/P2KPbPP/2R2BNR w k -|d2c2 d5a2 c2d1 d8d6|m2
r1b1kb1r/ppp2ppp/3q4/3np3/4N3/3P1Q2/PPP2PPP/R1B1KB1R b KQkq -|h7h6 e4d6 f8d6 f3d5|t
7r/rpk2ppp/4p3/2b1P3/1p3n2/3b4/6PP/4R2K w - -|g2g3 d3e4 e1e4 a7a1 e4e1 a1e1|m3
8/8/4k1K1/1r4p1/8/8/8/8 w - -|g6h5 e6f5 h5h6 b5b7 h6h5 b7h7|m3
r1bqkb1r/p1p2p2/4pn1p/1p1p4/Q3P3/3P1N1N/PP1P1PPP/R1B1K2R w KQkq b6|e4d5 b5a4|t
4r3/1Qp2pp1/1q2k3/3R1pR1/2P4p/4P3/P1P2P1P/7K w - -|g5g2 b6b7|t
rnb1k2r/pppp1ppp/3bp2n/5q2/3PP3/2N2N2/PPP2PPP/R2QKB1R b KQkq -|c7c6 e4f5|t
2k2r1r/ppp3p1/2n5/2b1pR2/4N1Q1/P2P2N1/1PP5/R1B2Kq1 w - -|f1e2 c6d4|t
3q1r1k/6pp/1p6/3B4/P2Q1p2/5b2/2P4P/1R4K1 w - -|a4a5 d8g5 g1f2 g5g2 f2e1 g2e2|m3
3k4/7R/7p/3p1P2/p7/P4K2/2P3PP/3R4 b - -|d8c8 d1d5 h6h5 h2h4 c8b8 d5d8|m3
2b2r2/1pp2Pkp/8/8/1p2R3/4P2P/1rq3P1/5RK1 w - -|e4g4 c8g4 f1f2 c2f2 g1h2 f2g2|m3
2kr4/ppp2p1R/8/4p3/2R5/P2q4/1P2KP2/8 w - -|e2e1 d3d1|m1
5b1r/5Pp1/2Q2k2/5p1p/2B5/1P6/P1P2PPP/R4RK1 b - -|f8d6 c6d6 f6g5 h2h4 g5g4 d6g3|m3
r1b1kb1r/ppp2ppp/2nq1n2/1N1p4/3Pp3/3BPN2/PPP2PPP/R1BQK2R b KQkq -|c8g4 b5d6|t
3k4/6Rp/8/3Pp3/4P2r/p1R2P1P/P5P1/4K3 b - -|h7h5 c3a3 h4e4 f3e4 d8c8 a3a8|m3
5k2/p7/1p1p4/6K1/7P/1b3q2/8/7r w - -|g5g6 f3g4 g6h7 g4g7|m2
5rk1/r4ppp/1p6/p3PR2/1bqP2P1/4B1Q1/PP4PP/R2K4 w - -|a2a3 c4d3 e3d2 d3d2|m2
rk6/pp3p2/7R/2p1b2P/1P2b3/P3Pp2/5P2/2K3r1 w - -|c1d2 c5c4 h6h8 e5h8 h5h6 c4c3|m3
1n1r1r2/p4p1k/3p4/7p/4P2Q/P5R1/1PP2PPK/1RB5 b - -|f8e8 h4h5|m1
7k/p1p3p1/5n1p/1r6/3P4/P1q5/7P/K2R3R w - -|a1a2 c3b2|m1
r3r1k1/2p2pp1/p1Q5/8/3bP1qp/P2B2P1/P2P3P/R1B3K1 w - -|g1g2 h4h3 g2f1 g4d1|m2
2R2kr1/7p/p3Kp2/8/8/8/2P5/R7 b - -|f8g7 a1g1 g7h6 c8g8 a6a5 g1h1|m3
b2r1k2/1rp5/p4Q2/1p5p/P6P/2p5/5P2/RR4K1 b - -|f8e8 b1e1 e8d7 f6e6|m2
8/1k4p1/3q4/1p3p2/7p/6RP/5PPK/8 w - -|f2f4 d6f4 h2g1 h4g3 h3h4 f4c1|m3
r5k1/p1p3p1/b1p1p3/3p3p/3PP3/1P1q4/3B1r2/2RK4 w - -|c1c2 f2f1|m1
r1b1k2r/ppp2pBp/2n5/8/8/3p4/PPP2PPP/R3K1NR b KQkq -|e8e7 g7h8|t
r1b2b1r/1ppk1p2/p2p1N1p/3Npp2/8/Q7/PPPP1PPP/R1B1K2R b KQ -|d7d8 a3c3 c7c6 c3a5 b7b6 a5b6|m3
1r3r2/5pk1/2B2b1p/1p2PQ2/8/4P3/PPP3PP/1RB2RK1 b - -|b8a8 e5f6 g7g8 f5g4 g8h8 g4g7|m3
r5k1/1p2p3/p7/3p3P/8/P2PB2P/1bq2P2/6K1 w - -|e3d4 b2d4 h5h6 c2f2 g1h1 f2g1|m3
5b1N/1ppkn3/7p/1Q1P1p2/8/7P/1P4K1/7R b - -|d7d8 h8f7 d8c8 b5e8|m2
3R1k1r/p3bpp1/2B1n2p/Q1B5/2P5/4P3/PP3PPP/2K4R b - -|e6d8 a5d8|m1
1k6/1pp2r2/4r3/P5p1/3Pn3/5K2/P5PP/R6R w - -|f3g4 f7f4 g4h5 f4h4|m2
r3k2r/ppp2ppp/8/3p4/1b6/5P2/2q2KBP/7R w kq -|f2g1 b4c5 g1f1 c2f2|m2
3r1rk1/ppp2pp1/3qb3/7Q/P2P4/1P2P1n1/2PB1bP1/3RR2K w - -|h1h2 g3h5 g2g3 d6g3 h2h1 g3h3|m3
r5k1/ppr3pp/3p4/8/3qPP2/8/PP4PP/R5K1 w - -|g1f1 c7c2 e4e5 d4f2|m2
r4rk1/p1p2ppp/4p3/3p1b2/2qP1B2/4P1P1/PPP2P1P/R1K4R w - -|c2c3 c4d3 e3e4 f5e4 f4e5 d3c2|m3
2k2b1r/5ppp/1B1p1qn1/2pPp3/4P3/P7/1P2QPPP/1K1R1B1R b - -|f8e7 e2a6 c8b8 a6a7 b8c8 a7c7|m3
7r/R2k1ppp/8/5P2/3B4/1N5P/5PBP/6K1 b - -|d7d6 f2f4 h8g8 d4c5|m2
r5k1/ppp1n1p1/2n1P3/3qp3/8/3B1rb1/PPPP2PP/R1B2K1R w - -|g2f3 d5f3 f1g1 f3f2|m2
r3k1nr/ppp2Npp/4pn2/3p4/2PP1q2/8/PP2PPPP/1R2KB1R w Kkq -|f7h8 f6e4 e2e3 f4f2 e1d1 f2d2|m3
r5k1/p5pp/1p3p2/8/2P3P1/P3r1KP/1P1q4/8 w - -|g3f4 d2f2|m1
4k3/R1p2p2/8/5P1p/6p1/2pR2PP/P7/2K5 b - -|g4h3 f5f6 e8f8 a7a8|m2
8/1p5p/4R2Q/5p2/P1P2k2/7P/3r4/6KR b - -|f4g3 e6e3|m1
r3k2r/ppp2ppp/8/3P4/2p1pqb1/2b5/6PP/3RK2R w kq -|d1d2 c3d2|m1
3R1k1r/2p1pp1p/7p/8/Q3NP2/P7/1r3P1P/5K1R b - -|f8g7 h1g1|m1
3q1r2/pp3k1p/3nb3/3Q2p1/4p3/2P1P3/PP3PPP/R3KB1R w KQ -|f2f3 e6d5|t
rk5r/pp4pp/8/2pQ4/8/3P1B2/P1P2PPK/1R6 b - -|b8c7 b1b7 c7c8 d5d7|m2
6kr/p6p/4p2p/8/5bP1/5K1P/2r1n3/8 w - -|f3e4 c2c3 g4g5 c3e3|m2
1rbq1b1r/ppp1kppp/3ppB2/1Q6/1n1P4/2N2N2/PPP1PPPP/2KR1B1R b - -|g7f6 b5b4|t
1rb2r2/pp1pNp2/7k/4PRpp/2P5/P3N2P/P1P3P1/3R2K1 b - -|a7a5 f5f6 h6g7 e3f5 g7h8 f6h6|m3
r2qkb1r/p1p2ppp/2p2n2/3pQb2/8/2N1PN2/PPP2PPP/R1B1K2R b KQkq -|d8e7 e5f5|t
8/p6R/1p1k4/8/3P4/bPQ3P1/P1P2PP1/6K1 b - -|a3b4 c3c7 d6d5 c7e5 d5c6 h7c7|m3
7k/p6p/6r1/8/8/7P/1QP1BP2/5K1R b - -|g6f6 b2f6 h8g8 e2c4|m2
6k1/2pb1ppp/8/p3p3/2q5/4BPP1/8/3KR3 w - -|g3g4 d7a4 d1d2 c4c2|m2
r2q1rk1/pppn1p1p/1B2pn2/3p4/6B1/P1P4P/1PP2PP1/R2QK2R b KQ -|c7c6 b6d8|t
3r4/7k/6p1/3p1Q2/8/P5P1/P5KP/8 w - -|g2f3 g6f5|t
8/2Q2R2/1k2p3/8/7P/1PN5/P2r2P1/4R1K1 b - -|b6a6 c7a7|m1
8/kp3Q2/2pp4/8/2P1p3/pR6/P1P2P1P/6K1 b - -|e4e3 f7b7|m1
6k1/pp3ppp/3r1r2/8/P3q3/5NPP/4K3/5B1R w - -|e2f2 e4f3 f2e1 d6d1|m2
5r2/4R3/2K3q1/8/3k3p/7P/6r1/8 w - -|c6c7 g2c2 c7b7 g6c6 b7a7 f8a8|m3
r4k2/ppp2pp1/3p4/4pP2/Q1Pn1q2/P2Pb3/1P5K/R1B5 w - -|h2g2 f4g4 g2h2 d4f3 h2h1 g4g1|m3
8/1p1r2pk/p7/3p3p/3P2qQ/4p3/PPP4P/RK3R2 w - -|f1h1 g4h4|t
r1b2Q1k/1p2n1p1/p6p/1p2P3/3P4/2P4P/P1PN2P1/R4RK1 b - -|e7g8 f1f7 a8b8 f8g7|m2
2rqk2r/1pp1b1Q1/p3p2p/3pR3/3P4/2P1B1P1/P1P2P2/R5K1 b k -|e7f6 e5e6|t
r3r1k1/ppp2ppp/8/3q4/8/3bp3/PP1nB1PP/2K3RR w - -|b2b4 d5a2 e2d3 d2b3 c1d1 a2d2|m3
8/3R4/8/kP6/1PK1B3/6P1/5P1P/8 b - b3|a5b6 d7b7|m1
r1b4r/pp1k1ppp/3b4/1p6/8/2PPnnP1/PP2Nq1P/R1K4R w - -|e2d4 f3d4 c3c4 f2c2|m2
rnb2r2/p3kp1p/2pp1Q2/1N2p3/4N3/3PP3/PPP3PP/R2K1B1R b - -|e7d7 f6d6 d7e8 b5c7|m2
8/2r1K3/8/3k2p1/1p1pn3/8/8/8 w - -|e7f8 d5e6 f8g8 e4f6 g8f8 c7f7|m3
2Q5/kp2R2p/3p2p1/1p1P4/8/8/PP3PPP/4K2R b K -|a7a6 b2b4 h7h6 c8b7|m2
8/4k3/3P3R/8/1P2P3/1P3K2/8/4R2n b - -|e7d7 e1c1 h1g3 c1c7 d7d8 h6h8|m3
6kr/5ppp/p7/6P1/qPp3r1/5b2/3B3P/3R1R1K w - -|f1f3 a4d1 f3f1 d1f1|m2
5bkr/p1R4p/3p4/6p1/3n4/7P/P4PBP/4R1K1 b - -|f8g7 e1e8 g7f8 g2d5 d4e6 d5e6|m3
r1b1kbr1/1pp2ppp/p3p3/1B1pP1q1/1P1P4/2P2Q2/2PN1PPP/R1B1K2R b KQq -|a6b5 a1a8 e8d8 f3f7|t
8/8/1R1k4/2RN1p2/3P3p/P3P2P/P4PP1/3N2K1 b - -|d6d7 c5c7 d7d8 b6b8|m2
8/pp3p1p/2kP4/8/P7/1P3Q1P/2r3P1/2rR2KR b - -|c6d7 f3f7 d7d8 f7e7 d8c8 e7e8|m3
r1bqkbr1/p1pnnppp/8/3ppN2/8/3BP3/PPPP1PPP/RNBQK2R w KQq -|d3e2 e7f5|t
6k1/4Q3/8/8/1p1P2P1/1P2P3/4K3/8 b - -|g8h8 g4g5 h8g8 g5g6 g8h8 e7f8|m3
5k2/2p2pp1/7p/8/4nR2/7P/1K4P1/8 b - -|f8e7 f4e4|t
r4k2/1p6/p3B3/2bN4/2P2p1R/8/PP4P1/1K2R3 b - -|a8a7 h4h8 f8g7 h8g8 g7h7 e1h1|m3
6Q1/1pk5/4pP2/1p1pNn2/3P4/3r4/P4PPP/1KR5 b - -|d3c3 c1c3 c7b6 g8d8 b6a7 c3a3|m3
r5k1/p1p2p2/1p4p1/8/2P5/4q1P1/PbbR3P/6Kn w - -|g1h1 c2e4 d2g2 e3c1|m2
2Q5/5R2/B5nk/3P1p1p/4p3/P5PP/5P2/6K1 b - -|g6e5 c8h8 h6g6 h8g7|m2
r1b1k1nr/pppn1p2/3p2pp/6N1/4P2Q/3B4/PPPP2PP/RNB3KR b kq -|e8d8 g5e6 d8e8 h4d8|m2
8/p1pQBp1p/4p3/1k1pP3/4q3/2P1P3/P1P2PPP/R5K1 b - -|c7c6 d7b7 b5a5 e7d8 a5a4 b7a6|m3
rn1qkb1r/ppp2ppp/3p1n2/4p3/3PP1b1/4BQ2/PPP2PPP/RN2KBNR w KQkq -|e3g5 g4f3|t
5k2/p1R3pp/P7/8/4P1K1/8/5r1P/6r1 w - -|g4h3 f2f3 h3h4 g7g5 h4h5 f3h3|m3
r2qkb1r/2pb1ppp/3ppn2/pN6/3P4/4N3/PPPK1PPP/R1BQ1B1R b kq -|f6e4 d2e1|t
5R2/2k5/3n3Q/2P2p2/8/7P/6P1/4K3 b - -|d6e4 f8f7 c7b8 h6f8|m2
8/4k2p/4n3/4pp1P/2K5/8/5r2/8 w - -|c4d5 f2c2 d5e5 c2c5|m2
5r2/p3B1pp/1b4k1/8/2Q4P/P4PP1/1P4K1/R7 b - -|f8e8 c4e6 g6h5 g3g4|m2
1r3k2/pp3pp1/5n2/1B1pp3/4Pnb1/5P2/P1PK3P/7q w - -|f3g4 f6e4 d2e3 d5d4|m2
k2r4/2Q3p1/7p/p1Rp4/P5P1/1P6/1K2R3/8 b - -|g7g6 c5a5|m1
r4k2/p4p2/2q5/3p1NpQ/3B4/3B4/PPP2PPP/R4RK1 b - -|f7f6 h5h8 f8f7 h8g7 f7e8 g7e7|m3
1r2k1r1/1p2n2p/2p2Q2/p1P1RP2/3p4/2N5/PPP2P1P/R4K2 b - -|e8d8 e5e7 d8c8 f6e6 c8d8 e6d7|m3
1k3r2/8/pp1p1r2/4p1Q1/1PP1P3/3P4/3KB2q/3R4 b - -|f8e8 g5f6|t
r3kb1r/p1p1p1pp/4p3/2p5/2P1n3/3B4/PP3PPP/R1B1K2R b KQkq -|a8d8 d3e4|t
4kr2/pp3pp1/1b5p/8/6B1/1Pp5/P1K5/R7 w - -|a1e1 e8d8|t
3rk3/8/5Q2/4R1pp/4P3/5N2/1P3PPP/5RK1 b - -|e8d7 f1c1 d8c8 f6e7|m2
8/pp6/6b1/2p2p2/4k2K/8/6r1/8 w - -|h4h3 e4f3 h3h4 g2g1 h4h3 g1h1|m3
8/2p5/8/b3K3/3p3k/3P4/5Q2/8 b - -|h4g4 f2g2 g4h5 e5f5 c7c6 g2g5|m3
r1b1kb1r/pppp1ppp/4p2n/8/2BPP3/2N2N2/PPn1KPqP/R1BQ2R1 b kq -|h6g4 g1g2|t
8/kr1r4/p2P1QP1/1p2N3/8/1P3B1P/1PP2PP1/1K2R1R1 b - -|a7b8 f6h8 b8a7 e5c6 a7b6 h8d4|m3
rnb1k2r/pppp1p2/4p2N/2P4p/7P/2P2Q2/P1P2PP1/R1B1KB1R b KQkq -|e6e5 f3f7 e8d8 c1g5|m2
r1bqkb1r/ppp2ppp/4pn2/8/B2n4/2N2N2/PPPP1PPP/R1BQK2R b KQkq -|f6d7 f3d4|t
4rk2/3Q3p/p7/4p3/4P1pP/8/PP3PKP/2R3R1 b - -|h7h5 c1c7 e8e7 d7e7 f8g8 c7c8|m3
8/5p2/ppr2k2/4R1p1/1P3P1P/8/P4P2/1K6 w - -|f4g5 f6e5|t
R7/5p2/5k2/6pp/p4p2/P1rB1K1P/5P2/8 w - -|a8a7 c3d3|t
6k1/p3n1p1/8/8/8/5R2/q1r5/3K4 w - -|f3f8 g8f8 d1e1 a2a1|m2
r1bq3r/pp3k1p/3N1p2/2p2p2/4pQ2/2P5/P1P2PPP/R3KB1R b KQ -|f7g6 f4g3 g6h6 d6f7 h6h5 f1e2|m3
r2k3Q/p1p2p1p/2qb4/3R1Pp1/1P6/2P2N2/P4PPP/R1B3K1 b - -|d8e7 c1g5 f7f6 g5f6 e7d7 f3e5|m3
4r1kr/1p3p2/3p1R2/1p1Pp3/2P1B1p1/7p/PP1Q3P/1K1R4 b - -|b5c4 d2g5 g8f8 f6f7 f8f7 d1f1|m3
R4bkr/2R5/2p4p/2P3p1/3p4/3B1PP1/2P3P1/2K5 b - -|h6h5 d3c4|m1
3r2k1/ppp2p2/5P2/6pp/PB1r2q1/5pP1/4K2P/1N1R1R2 w - -|e2e3 g4e4 e3f2 e4e2 f2g1 e2g2|m3
3r4/1p3p1k/4b1p1/1P6/3R4/6P1/2P5/QK6 b - -|d8d7 d4h4 h7g8 h4h8|m2
N2k1b1r/pp3Bpp/2n5/3Qp3/8/1P6/P1nP1P1q/R1B2KN1 b - -|d8c8 d5e6 c8b8 e6e8 c6d8 e8d8|m3
1N3r2/1Q5k/4pP1p/1B2P3/6R1/8/6PK/R7 b - -|f8f7 b7f7 h7h8 f7g8|m2
rnbqkbr1/pppp1ppp/5n2/3p4/2B5/2N1PN2/PPP2PPP/R1BQK2R w KQq -|h2h3 d5c4|t
3r4/k4p1p/2N5/pQ6/8/4P2P/P3P1P1/2K2B1R b - -|a7a8 b5a6|m1
r1bq1rk1/pppn1ppp/4p3/8/2BP4/3QP1P1/PPP2PP1/R3K2R b KQ -|f7f6 c4e6 f8f7 d3h7|t
6Q1/5Rp1/6kp/4r1p1/6P1/2P4P/P1PK4/3R4 b - -|e5d5 d2c1 d5d1 c1d1 h6h5 g8g7|m3
1k6/1n1R4/8/3p4/3P3p/8/P1P3PP/1Q5K b - -|b8a8 b1b7|m1
r2r2k1/p5p1/7p/1p1p1p1P/2q2n2/P7/5P2/3R2K1 w - -|d1a1 c4e2 a3a4 e2f3 a4a5 f3g2|m3
3R2k1/p1p4p/5Q2/1q2P3/8/8/P1P3PP/3R3K b - -|b5e8 d8e8|m1
2Rb1k1r/1Q2R1pp/8/p2p1p2/1P1P4/P7/5PP1/5K2 b - -|a5a4 c8d8|m1
r2k3r/5Q2/p1ppB2p/4b1B1/4P3/2N5/PP4PP/6K1 b - -|h6g5 f7d7|m1
r1kq4/pppN4/8/3Rp3/6Q1/4P1P1/PPP2P1P/2K4R b - -|d8e7 d7b6 c8b8 g4c8|m2
1r2k3/p5Q1/1r1p4/2p1PB2/8/1P6/P1P3PP/R3R1K1 b - -|c5c4 e5d6 e8d8 g7f8|m2
1r1k2r1/pp1b1pBp/8/1PPQ4/P3p3/4P3/2P2PPP/R2R2K1 b - -|f7f6 d5d7|m1
2r4r/p3kppp/1p6/2p1N3/2Q2B2/2P4P/PP3P1P/R6K b - -|c8a8 c4f7 e7d8 f7d7|m2
2K5/1P6/2R4p/q3pk2/8/8/8/8 b - -|a5b4 b7b8q b4b8 c8b8|t
r2r2k1/p1p2ppp/2p1p3/7P/8/2Bq4/P7/5K2 w - -|f1e1 d3c3 e1e2 d8d2 e2e1 c3c1|m3
rk3r2/ppp1b1Q1/1qn2p2/8/8/P1BP4/1P3PPP/R3R1K1 b - -|e7c5 g7f8 c5f8 e1e8 c6d8 e8d8|m3
5b1r/p1B2kp1/3p3p/8/2p3P1/5Q2/PPP2P1P/R3R1K1 b - -|f7g8 f3f5 f8e7 e1e7 h8h7 e7e8|m3
rn1qk2r/ppp2ppp/8/3P4/2nP2b1/2N5/PPP1N1PP/R2Q1BKR w kq -|e2g3 g4d1|t
r3r1k1/5p2/p4Q2/R7/4P3/P7/P1q2PPP/4RK2 b - -|e8e4 a5g5 g8f8 f6d6 f8e8 g5g8|m3
r2k1b2/pp2p1p1/4p3/6P1/4P2r/3q1N2/PP6/R1B1Kb2 w Q -|e1f2 d3e2 f2g3 e2g2 g3h4 g2h3|m3
5rk1/pp5p/4p1p1/Pb1pP3/3P3P/3N1p2/1P3P1P/3qN1KR w - -|a5a6 b5d3 h2h3 d1e1 g1h2 e1f2|m3
8/p2r2Rp/2k5/2p5/2P5/2K5/PP5P/8 w - -|c3c2 d7g7|t
r4rk1/ppp2p1p/5Pp1/3Pp3/2p5/4Q3/P4P1P/3K1R2 b - -|a7a5 e3h6 a8b8 h6g7|m2
r5k1/6pp/4p3/N2p1p2/7q/7n/P1P2R2/6K1 w - -|g1g2 h4f2 g2h3 g7g5 a5b7 g5g4|m3
3R1b1r/4r1pp/1Q6/3kp3/8/1P1NP3/1PP3P1/2B3K1 b - -|d5e4 d3f2 e4f5 e3e4|m2
1r1b1k2/1p3p2/P2p4/4p3/1p1n2q1/8/8/6K1 w - -|g1h2 d4f3 h2h1 g4g1|m2
8/5p1p/7r/4pp2/4k3/8/1p3K2/8 w - -|f2g1 e4f3 g1f1 h6h1|m2
6r1/2p2p2/4k3/5p2/8/4Pq1p/P5RP/6RK w - -|e3e4 h3g2 g1g2 f3g2|m2
8/8/8/6Q1/4K3/7k/8/8 b - -|h3h2 e4f3 h2h3 g5h6|m2
r1b2r1k/5p2/pp1pp2P/2p5/5P2/3P2RP/1P5K/R1B2q2 w - -|g3g8 f8g8 h6h7 g8g2|m2
6k1/5ppp/5b2/rp1p1n1P/p7/8/1P2r1PR/6K1 w - -|h5h6 f6d4 g1f1 f5g3|m2
r3kb1N/pppbq2p/3p2p1/2nPp2Q/2B5/8/PPPP1PPP/R1B1K2R w KQq -|h8f7 g6h5|t
r1b1k2r/pp2bppp/2p5/3pqn2/8/2BBPP2/PPP2P1P/RN2QRK1 b kq -|c8d7 c3e5|t
r1bqk2r/pp1n1ppp/3Qp3/2p5/2P1n3/4PN2/PPP1BPPP/R1B1K2R w KQkq -|c1d2 e4d6|t
r4rk1/1bp2ppp/3p4/4p3/4q3/PPp1P1P1/2P4P/R3KB1R w - -|f1g2 e4e3 e1d1 e3d2|m2
r4k1r/p1p2ppp/2p5/2b5/6n1/2N4P/PPP1QqPK/R1B2R2 w - -|e2g4 f2f1|t
4r1k1/3r2bp/p6p/2p1p3/P1P1p3/5B2/2P2PPP/1R2R1K1 w - -|b1b3 e4f3|t
r1b1kb2/ppp1ppp1/5n2/1N1p4/8/4P3/PPPPKPP1/RNBQ3q b q -|h1h8 b5c7 e8d8 c7a8|t
r1bq1rk1/pp1p1p1p/6pB/3QN3/8/8/PPP2PPP/R3KB1R b KQ -|f8e8 d5f7 g8h8 f7g7|m2
r5k1/1pp1rp1p/3q4/p2P1b2/2R5/P1N2P1p/1P1Q1P2/3R2K1 w - -|f3f4 d6g6 g1h2 g6g2|m2
r2r4/pQ4k1/2ppB2p/4n3/8/1P6/P1P2PPP/R3R1K1 b - -|g7f8 e1e5 d8d7 b7d7 a8b8 d7f7|m3
r7/2R2p1p/p1k5/2p1BP2/PpN5/8/2P2KPP/4R3 b - -|c6d5 c4b6|m1
6k1/pbp2ppp/1q6/8/3N2P1/2r2P1P/7K/8 w - -|f3f4 b6d4 f4f5 d4f2|m2
r2qk2r/ppp1bppp/2n5/4p1Q1/2Ppn3/P2P1b2/1P1N1PPP/R1B1KB1R w KQkq -|g5g7 e7f6|t
2rb1k1r/pQ2Rppp/8/3p4/3P4/P7/1PP2PP1/R1B3K1 b - -|c8c2 e7f7 f8g8 f7g7 g8f8 b7f7|m3
6k1/2p2p1p/3rB3/1p2n1p1/1p1pPn2/3P4/3r1PPK/8 w - -|e6b3 d6h6 h2g1 f4e2 g1f1 h6h1|m3
1k6/8/P1K1N3/1B1p4/8/P7/2P5/8 b - -|d5d4 c6b6 b8a8 a6a7 d4d3 e6c7|m3
5rk1/1R6/6Pp/p2B1p2/P2P4/6Q1/1P6/6RK b - -|g8h8 b7h7|m1
r2qkb1r/2p3p1/p1ppP2p/8/4n1P1/5N2/PPP1P1BP/R1BQK2R w KQkq -|f3d2 d8h4 e1f1 h4f2|m2
7k/1R6/1p4pp/8/3PKPN1/2r3P1/7P/8 b - -|h6h5 g4f6 c3c7 b7c7 b6b5 c7h7|m3
6kr/1p3p2/3p3p/3p4/8/4K2b/2P2P1P/4q3 w - -|e3f3 e1e4 f3g3 e4g4|m2
1k3b1r/ppp1rRpp/8/8/3P4/1P2P3/P1P3PP/R1B3K1 w - -|g2g4 e7f7|t
2k4r/pp1r3p/4Q3/3p4/3P4/2N5/Pqb1PPPP/R3KB1R w KQ -|a1d1 b2c3 d1d2 c3a1 d2d1 a1d1|m3
8/1pp2Q2/3b1B2/p4k1p/4r3/3BP3/PPP2PPP/3R1RK1 b - -|d6e7 d3e4 f5e4 f7h7|m2
r4b1r/p3kppp/1q1pb3/4n3/5N2/2Q1P3/PPP1BPPP/R3K2R b KQ -|e6f5 f4d5 e7d8 d5b6|t
r1b1k1nr/pppp1ppp/7B/4n3/2N1P3/5N2/PPP2PPP/R2K1B1R b kq -|e5c4 h6g7|t
r7/pbp1k1Q1/1bp1p3/3pP3/2B1N3/8/PPPR1PPP/2K4R b - -|e7e8 e4f6 e8d8 g7f8|m2
8/1pB1Q2k/1p3P2/1p2K2p/1P6/5P1P/8/2R1R3 b - -|h7h8 e7g7|m1
r1k2b1r/pbp3qp/4Q3/2pp2p1/3P4/B1P1P3/P1P2PPP/3R1RK1 b - -|c8b8 e6e8 b7c8 d1b1|m2
2k2b1r/p3p2p/pBQ3p1/8/3p4/8/PPPN1PPP/R4RK1 b - -|c8b8 c6c7 b8a8 c7c8|m2
rnb1k2r/pppp1ppp/8/1N6/1q2P3/8/PPP2PPP/R1QK1B1R b kq -|b4e7 b5c7|t
5rk1/p1p3pp/8/4pb2/1P2P2P/2q5/1r6/1K5R w - -|b1a1 c3a3|m1
5k1r/1pp2ppp/8/3p3b/1Pq1PP2/8/rQP2KPP/7R w - -|b2e5 c4c2 f2g3 c2g2 g3h4 g2g4|m3
5rkr/5p2/5QPp/2B5/8/8/PP5P/R4K2 b - -|f7g6 f6f8 g8h7 f8f7|m2
6k1/1pp5/p2nb3/4p2P/P5P1/5q1K/1PP5/8 w - -|h3h2 e6d5 h5h6 f3g2|m2
7K/8/7p/6q1/3k4/8/8/8 w - -|h8h7 d4e5 h7h8 e5f6 h8h7 g5g7|m3
3r2k1/p1p2p2/1p4p1/8/P1P1b2P/5qP1/1b4R1/7K w - -|g3g4 f3g2|m1
6kr/2N2ppp/8/2Q5/2P1R3/5NP1/PK4PP/8 b - -|h7h6 e4e8 g8h7 c5f5 g7g6 f5f7|m3
1k3b1R/3n4/4b3/1pp5/p4p2/K4P2/8/5r2 w - b6|h8h7 f1f2 h7h8 f2a2|m2
r2qkb1r/pppn1ppp/8/3npb2/8/1Q1NB3/PPP1PPPP/RN2KB1R b KQkq -|c7c5 b3d5|t
4r3/1p3p2/6p1/p6p/P6P/1k2K1P1/8/3q4 w - -|e3f2 e8e2 f2f3 d1f1|m2
r1bqk2r/1pppBppp/p7/3NQ3/B7/5N2/PPP2PPP/R3K2R b KQk -|f7f5 e5g7 a8b8 d5f6|m2
rR4k1/p1Q2p2/2b3pp/3p4/3Np2P/4P3/P1P2PP1/R5K1 b - -|g8g7 c7e5 f7f6 e5e7|m2
5rk1/pp3ppp/5n2/2P5/1p6/1P1r4/P4qPP/RK5R w - -|h1c1 d3d2 c1c2 f2f5 c5c6 f5c2|m3
2Q1k2r/1p4bp/8/p4P2/2p5/3B4/PPPP1PPP/R1B1K2R b KQ -|e8f7 c8e6 f7f8 d3c4 h8g8 e6f7|m3
rk1Q4/5p1p/2p5/pp2N3/8/4P2P/P3P1P1/2K2B1R b - -|b8a7 d8c7 a7a6 e5d7 a8b8 d7b8|m3
5k1r/p6p/6p1/6r1/p4q2/P7/7K/3R4 w - -|h2h1 f4h4|m1
1r1qkb1r/ppp1ppp1/4bn2/3p2p1/4Pn2/8/P1PNKPPP/R1BQ1B1R w k -|e2f3 e6g4 f3e3 d5d4|m2
1k6/p1p3p1/2p3n1/3p3q/3P3p/N3r3/PPP3R1/6K1 w - -|g1h1 h5d1 g2g1 e3h3 h1g2 d1f3|m3
r1b4r/1p1k2bp/pQ1p2p1/3R4/2pN1B2/2Np4/PP3PPP/4R1K1 b - -|g7e5 e1e5 a8b8 b6d6|m2
2rk3r/2pnpp1p/2Q4p/8/3RNP2/P7/1P3P1P/4K2R b K -|d8e8 c6d7 e8f8 d7c8 f8g7 h1g1|m3
3r1rk1/ppp2p1p/4pP2/8/3P2PR/P1P3N1/1P1B1P2/1Q2KB2 b - -|h7h6 h4h6 f8e8 b1h7 g8f8 h7h8|m3
5Q2/5ppp/3pk1b1/4p3/2P1P1P1/P2P1P2/1R4BP/n4K2 b - -|e6d7 b2b7 d7c6 f8c8|m2
4K3/2q5/4k3/8/8/8/8/8 w - -|e8f8 c7f7|m1
8/5p2/1p4p1/p1pk4/8/6r1/3K3p/8 w - -|d2e1 g3g2 e1d1 h2h1q|m2
1kb4r/ppp3p1/4p2p/3P4/Pb3p1P/8/r7/5K1R w - -|d5e6 h8d8 e6e7 d8d1|m2
1k2rb2/2p1p3/p3p2p/4q2r/2p1P3/5p2/PPQ4P/3RR1K1 w - -|c2c4 e5h2 g1f1 h2g2|m2
r2qkb1r/pppb1ppp/2n1p1N1/2P5/3Pp3/4B3/P1P1PPPP/R2QKB1R b KQkq -|c6b4 g6h8|t
r1bq3r/ppppkppp/2n2n2/4b3/4P3/2NBQ3/PPP2PPP/R1B1K1NR w KQ -|b2b4 e5c3|t
2k3Q1/p1p2Q2/2pb4/8/8/2p1P2P/PPP2PP1/R1B2RK1 b - -|c8b7 f7b3 b7a6 g8c4 a6a5 c4a4|m3
6R1/2k3p1/7p/8/3b4/8/KP4r1/2r5 w - -|g8a8 g2b2 a2a3 c1a1|m2
r5k1/1pp3pp/pn6/4p3/PP1n4/q7/3K1R2/8 w - -|b4b5 b6c4 d2d1 a3a1|m2
4rr1k/p1p2ppp/8/5P2/1P6/4q3/PP2K2P/R6R w - -|e2f1 e3f3 f1g1 e8e2 f5f6 f3f2|m3
r4rk1/ppp3pp/3bb3/4P3/2Pp4/1P1B1p1q/P2P1P1K/R1B2R2 w - -|h2g1 h3g2|m1
r2k3r/2pn1p1p/bp1bp3/8/p2PnPp1/PKB1P3/BPP4q/RQ4N1 w - -|b3a4 a6c4 c3a5 a8a5|m2
2k3r1/1R3b2/p1Q3pp/5p2/P6P/8/8/6K1 b - -|c8d8 c6d7|m1
r7/2p3N1/1k6/8/3P4/P7/r6P/3K2R1 w - -|h2h4 a2a1 d1d2 a1g1|t
6r1/2B3kp/3p1b2/3P1qp1/2P5/8/1P1K4/2R5 w - -|d2e3 g8e8 e3d2 f5f2 d2d3 e8e3|m3
3r4/1p4P1/pkb1K3/2p5/6p1/1PQP4/P4r2/8 w - -|d3d4 d8e8 e6d6 f2f6|m2
5R2/qk3p1r/6pp/2r5/Q7/2P5/5P1P/1R3K2 b - -|a7b6 a4a8 b7c7 a8d8 c7b7 d8b6|m3
r1k2b1r/2p2ppp/p7/1pNpp3/1nB5/2K1B1P1/PP2NP1P/4q3 w - -|c3b3 d5c4 b3a3 b4c2|m2
r1b2rk1/pp1n1p1p/8/3p4/2PQ1NP1/3B4/P4KP1/R6R b - -|h7h5 d3h7 g8h7 h1h5 h7g8 h5h8|m3
3k4/6R1/7p/2p5/2P5/q7/5P2/4R1K1 w - -|e1e2 a3a1 g1g2 a1g7|t
r3k3/pppn2p1/3b4/5p2/1P6/6p1/P1P3P1/4qBK1 w q -|a2a3 e1f2 g1h1 f2f1|m2
6rk/pPp5/4b2p/8/1q2p3/5RK1/8/8 w - -|g3h2 e4f3 b7b8q b4h4|m2
2k5/p3QNpp/8/4Pp2/2P5/8/q4PKP/4R3 b - -|a2a5 f7d6 c8b8 e7b7|m2
4Q3/2B2k2/8/2P5/1P3P2/3K2P1/2P5/4R3 b - -|f7g7 c7e5 g7h7 e1h1|m2
r1bq1rk1/ppp1bppB/4p3/3pn3/3N4/2N5/PPPP1PPP/R1BQ1RK1 b - -|g8h7 d1h5 h7g8 h5e5|t
r1bqkb1r/pppppppp/5n2/4n3/3P4/2N1P3/PPP1NPPP/R1BQKB1R b KQkq d3|e7e6 d4e5|t
8/7k/3p3p/1p1P2p1/8/P2r3P/3q4/1R5K w - -|b1b2 d2b2 a3a4 d3d1|m2
2Rk1b1r/1p4pp/p7/5Q2/b2P1P1N/8/PP4PP/5RK1 b - -|d8e7 f1e1 e7d6 f5e6|m2
2r1kb1r/Rpp2pp1/3p2p1/2n5/3pN2q/1P1P3P/1P3PK1/2B2R2 w k -|e4c5 h4h3 g2g1 h3g4|m2
1rb2r2/pp1k4/1b4p1/4Q1Np/1P6/8/1PP2PPP/R2R2K1 b - -|b6d4 d1d4 d7c6 e5c5|m2
r5k1/p4pp1/1p1p4/3P3p/2P1bB2/1qb4P/4RPP1/3K1BR1 w - -|e2c2 b3c2|m1
4r1kr/p5pp/8/3BNb2/1P1NQB2/8/1PP2PPP/R3K2R b KQ -|f5e6 d5e6 e8e6 e4a8 e6e8 a8e8|m3
4rk2/5p1r/3B4/1p4Qp/8/2P5/P1P2PPP/R4RK1 b - -|e8e7 g5e7 f8g7 d6e5 g7g8 e7d8|m3
r1bq3r/ppp1kppp/4p3/6Q1/1b2P3/2PP4/PP3PPP/R3KB1R b KQ -|f7f6 g5g7|t
1Q3b2/p2kpp2/5p2/8/4rN2/P3B2P/1P3P2/2KR3R b - -|d7c6 b8c8 c6b5 d1d5 b5a4 c8c2|m3
r3kb1r/pp1qp1pp/2nP4/1p2Qp2/3P2b1/8/PPP2PPP/RNB1K1NR w KQkq -|c1e3 c6e5|t
6nr/1k3Q1p/p4pn1/8/8/2K2P2/PPP3PP/R1BR4 b - -|b7c8 f7e6 c8b8 e6b6 b8a8 d1d8|m3
1r4k1/1p3ppp/8/p7/3q4/1R6/2P2PP1/4K1R1 w - -|b3b1 b8e8 e1f1 d4c4|m2
8/p4r2/2p4p/2k4P/p1P1p3/6K1/5rP1/8 w - -|g3h4 f2g2 h4h3 f7g7 h3h4 g2h2|m3
4Q3/2r2p1k/4p1P1/2p2b2/p7/P2P1B2/1PR5/3R2K1 b - -|f7g6 c2h2 h7g7 e8h8 g7f7 h2h7|m3
r1bnk1nr/ppp1bppp/8/4p3/4PB2/2N5/PPP2PPP/RN2KB1R w KQkq -|f2f3 e5f4|t
4k2r/rpp2p2/4b1pp/5q2/7P/4bP2/PP1P1P2/R1B4K w k -|d2e3 f5f3 h1h2 e6h3 h4h5 f3g2|m3
6k1/6p1/2r4r/p2P1pR1/7P/6Q1/P4P2/R6K b - -|c6f6 g5g7 g8f8 g7g8 f8e7 g3c7|m3
rn3rk1/ppN1bqpp/8/8/8/3B4/PPPP1PPP/R1B1R1K1 w - -|e1e7 f7f2 g1h1 f2f1 d3f1 f8f1|m3
4N2k/1p6/8/3N1p1P/p7/2Q2B2/1P3PP1/1R4K1 b - -|h8h7 c3g7|m1
2k5/ppp3p1/1q6/4p3/P7/1N1r4/KP2n3/R1B5 w - -|a4a5 b6b3 a2b1 e2c3|m2
r1r1k3/p5Rp/5Qn1/8/1p6/7P/P1P2PP1/B3R1K1 b - -|g6e7 f6e7|m1
8/5Bp1/6R1/1P1p1p2/3PbPk1/p7/P4RPK/1r6 b - -|g4h4 g2g3 h4h5 g6g5 h5h6 g5h5|m3
rk3r2/p1pR1p1Q/8/4p3/6P1/3P4/PR5P/4K3 b - -|b8c8 h7f5 f8e8 d7e7 c8d8 f5d7|m3
3R1k2/5rnp/2B4Q/4Pp2/5P2/7P/PPP4P/5RK1 b - -|f8e7 h6d6|m1
2r3r1/2p3p1/1k2P2p/8/5P2/1Q2P3/PP4PP/3R2K1 b - -|b6a7 d1d4 c8b8 d4a4|m2
1r2k2r/p1p2ppp/4p3/8/3nPP2/2bP4/1p1NB1qP/1R2K2R w K -|e2f1 g2d2|m1
4Q1k1/2q3p1/2N1p2p/4P3/2P5/4B3/1PP3P1/5RK1 b - -|g8h7 f1f8 c7f7 e8f7 h6h5 f7h5|m3
3B1r2/pp1k2pp/3p2p1/3pp3/6K1/4P3/4q1PP/8 w - -|g4g3 f8f2 d8c7 f2g2 g3h4 e2g4|m3
6k1/1p3p2/p2pp1bp/3n4/3P1P2/7R/P3r2B/K7 w - -|h3h6 d5c3 h6h8 g8h8 d4d5 e2a2|m3
5r1k/2p4p/2p1P3/p2p4/8/1PB1Q2P/1PP1RPP1/R5K1 b - -|d5d4 e3d4 f8f6 d4f6 h8g8 f6d8|m3
1r6/rp3kR1/2b5/3pP3/p2P2R1/P1N5/1PP3P1/7K b - -|f7e6 g4g6 e6f5 g6f6|m2
r1b4r/p1Q2pbp/4k2p/3p1n2/2P5/1q6/5PPP/3K2NR w - -|d1e1 g7c3 e1e2 b3c2 e2f3 c2e4|m3
r3kb1r/pp4pp/2pqpn2/8/QnNP4/4P3/PP3PPP/R1B2RK1 b kq -|g7g6 c4d6|t
8/8/8/8/4K3/2Q5/6P1/2k5 b - -|c1d1 c3b2 d1e1 e4e3 e1d1 b2d2|m3
8/1ppR1pk1/4p1p1/3p4/1r1PN3/1B2q2r/3K4/8 w - -|d2d1 b4d4 d1c2 e3b3 c2c1 d4d1|m3
8/ppp2kp1/6p1/4p2p/P2nPbK1/8/1r5P/R7 w - h6|g4h3 b2h2|m1
r1b2rk1/p2n1ppp/8/2p1p3/2PpPBn1/q4N2/P1PQ1PPP/1K1R1B1R w - -|f4g5 a8b8 d2b4 b8b4 b1a1 a3c3|m3
7r/5Rpp/8/4kP2/5P2/1N2B2P/6BP/6K1 b - f3|e5d6 e3c5|m1
r4rk1/ppp2ppp/3pb3/7P/1P1pq3/P7/3P1P1b/R1B1KR2 w - -|e1d1 e6b3|m1
r4k2/2R5/p5Q1/8/4P2P/6P1/PP3PK1/6R1 b - -|a8c8 g6f7|m1
1n1r1rk1/Nppqbp1p/5n2/3p2pN/3Pp3/2B1P2P/PPP2PP1/R2Q1K1R b - -|e7d6 h5f6 g8h8 f6d7|t
5k1r/1p3p1p/p3b3/8/5p2/P7/KP3PPP/3q1B1R w - -|b2b3 d1b3 a2a1 b3a2|m2
8/8/8/1p6/3k4/8/6q1/4K3 w - -|e1d1 d4d3 d1c1 g2c2|m2
r4b2/pp1qp3/3p3p/2p5/4k3/1N3Q1P/PPP2PP1/3R2K1 b - -|e4e5 d1e1|m1
2r5/1krR3p/4p1p1/1Q2P3/5P2/6P1/1P5P/5R1K b - -|b7a7 f1a1|m1
1rr3k1/p1p2p1p/2p1pQ2/1b1pN3/3P4/2B4P/PPP2PP1/R3R1K1 b - -|c8f8 c3d2 b8a8 d2h6 a8b8 f6g7|m3
r2k1b2/pp2p1p1/4Pn2/P7/K7/5N2/1pq2PPP/R4B1R w - -|a4b4 f6d5 b4b5 a7a6|m2
r2qk2r/ppp1bp2/5p2/5Q1p/3P1p2/2P5/P1P2PPP/1R2KB1R b Kkq -|e8g8 f1d3 f8e8 f5h7 g8f8 h7h8|m3
4k3/2p3p1/2n3Qp/3P4/8/2K1P3/2P2PPP/3R4 b - -|e8f8 d5c6 f8e7 d1d7 e7f8 g6f7|m3
r5k1/1ppb1rp1/2n1p2p/2P1P3/pB4PP/P4q2/8/R6K w - -|h1h2 f3f2 h2h1 f7f3 b4a5 f3h3|m3
3qkb1r/2p2ppp/p1Bn4/5n2/3P4/2N5/PPbBNPPP/R4RK1 b k -|e8e7 c3d5 e7e6 e2f4|m2
4r1k1/pp4pp/1p6/3pPpb1/P7/1P6/2r1KPPP/8 w - -|e2d3 e8c8 f2f4 g5f4 e5e6 c2d2|m3
2k2b1r/1pp3pp/p7/4Kq2/2P1N3/5r2/5P1P/8 w - -|e5d4 c7c5 e4c5 f8c5|m2
r1b1k2r/ppp2p1p/4p1n1/3qQ1B1/3P4/P7/1PP1BPPP/R3K1NR w KQkq -|g5h6 g6e5|t
r1b1r3/1p1p2pp/6kn/p2P4/3P1Q2/1PPB4/1P3PPP/2KR3R b - -|g6h5 h2h4 e8e5 d4e5 a8b8 f4g5|m3
3r2k1/R1Q3p1/8/8/2bP1B2/6N1/2P2P1P/6K1 b - -|d8d7 c7d7 c4f7 d7f7 g8h8 f7g7|m3
8/6Q1/2r4R/5pR1/4PP1k/7P/P6K/8 b - -|c6h6 g7h6|m1
8/p4p1k/8/B4PQ1/3P4/7P/2r3P1/1R4K1 b - -|c2c4 f5f6 c4c1 b1c1 a7a6 g5g7|m3
r2qkb1r/pp2pppp/6N1/2np4/8/2n2P2/PPP1P1PP/R1BQKB1R w KQkq -|c1f4 c3d1|t
r3kb1r/ppp2ppp/B2p4/2n5/3P2K1/4p3/PPPB2qP/R2Q3R w kq -|g4h4 f8e7 h4h5 g2g5|m2
4kbr1/5p2/3B1p1p/3np3/4q3/1P6/P4PPP/2r1NRK1 w - -|d6f8 e4e1 h2h3 e1f1 g1h2 g8g2|m3
rk6/2p5/p5p1/1P6/2P3P1/3Pb3/3r3P/5K1R w - -|b5a6 a8a6 c4c5 a6a1|m2
r1bq3r/1pp1k1p1/p6p/3PQ3/1b1P4/2N4P/PPP3P1/R4RK1 b - -|e7d7 e5e6|m1
5R2/2p5/3r2k1/3P3p/5p2/7P/2r1pK2/4R3 b - -|g6g5 e1g1 g5h4 f8f4 h4h3 g1h1|m3
8/k7/2N4R/8/8/3r2b1/8/1R4K1 b - -|a7a6 c6b8 a6a7 h6a6|m2
r4k1r/p4p2/7p/8/4q3/7P/2K2p2/R4R2 w - -|c2c1 a8c8 c1b2 e4b4 b2a2 c8c2|m3
r3kb1r/p1p2ppp/2b5/3n4/5B2/2N5/PqP1PPPP/R3KB1R w Kkq -|f4e3 b2c3 e3d2 c3a1 d2c1 a1c1|m3
2r3k1/6r1/1R5p/5p1p/4p3/P4q2/1RP1KP2/8 w - -|e2d2 f3f2 d2c1 g7g1|m2
3r1r1k/p1p2p1p/4nq2/2R5/8/3P2P1/P1P2pBP/2K5 w - -|c5a5 f6a1 c1d2 a1e1|m2
4r1k1/ppr3pp/3p4/5q2/8/3K4/PP4PP/R7 w - -|d3d4 f5e4|m1
5kr1/ppp2ppp/8/4P3/2q2P2/2P4P/P1Pr4/4R1K1 w - -|e1e2 c4e2 e5e6 d2d1|m2
3k4/pp6/2p3P1/8/8/8/r7/1K6 w - -|g6g7 a2g2 g7g8q g2g8|t
8/2pK1p1p/4pk2/4p3/8/2r5/8/8 w - -|d7e8 c3d3 e8f8 d3d8|m2
r1br2k1/pp3p2/5Q2/7p/2B3P1/8/P3NKP1/R6R b - -|d8d7 h1h5 a8b8 f6h8|m2
3Q4/8/6p1/6k1/2bQ4/7p/1P3P2/6K1 b - -|g5f5 d8f6|m1
r1bqk2r/ppp1nppp/8/3pn3/8/P3P3/1PPQNPPP/R1B1KB1R w KQkq -|g2g3 e5f3 e1d1 f3d2|t
5rk1/ppp2pp1/4b1r1/P6p/3P1b2/2P5/7K/3R4 w - -|h2h1 e6d5|m1
5b2/1p1k2p1/4Q3/1p1B3r/5PRP/P3B3/2P5/R1K5 b - -|d7c7 e3b6 c7b8 e6e8|m2
2r1r1k1/ppp3p1/7q/P3p3/4R3/8/1P1p2PP/6K1 w - -|e4d4 h6e3 g1f1 e3e1|m2
1BR1k2r/5ppp/1p2pq2/1p3b2/1Q1Pp3/4P3/P4PPP/4K2R b Kk -|e8d7 b4d6 d7c8 d6c7|m2
r1bq1rk1/4nppp/1p3b2/1N1p4/P7/1P2B3/2PQPPpP/R3KB1R w KQ -|f1g2 f6a1|t
8/p6R/3k1pp1/8/5q2/R7/6PK/8 w - -|h2h1 f4c1 h1h2 c1a3|t
6Q1/1pp1kpp1/p6p/4P3/6q1/3B1b2/1PP2P1P/4R1K1 w - -|g1f1 g4g2|m1
2k5/1p3p1p/3Q4/p2p3P/5P2/6NP/1PP5/5RK1 b - -|f7f5 f1e1 b7b6 e1e7 h7h6 d6c7|m3
r1b5/pppk3p/4B3/4Q3/3P3P/2P1P3/P1P2PP1/R3K2R b KQ -|d7d8 e5f6 d8e8 f6f7 e8d8 f7f8|m3
3kr2r/ppp2Rpp/8/4P1b1/2P1N3/2PQ4/P5PP/R1B3K1 b - -|d8c8 d3d7 c8b8 d7c7 b8a8 c7b7|m3
r1b2k1r/ppp2B1p/7p/4N3/1n1P4/2P1q3/PP5P/3K2RR w - -|g1e1 c8g4 e5g4 e3d3 d1c1 d3c2|m3
8/2p3p1/5k2/5p1p/5P1r/2q5/5K2/8 w - -|f2e2 h4h2 e2d1 c3a1|m2
3r2k1/prp2ppp/8/8/2P3Q1/8/P4qPP/R2K3R w - -|g4d7 d8d7 d1c1 f2d2|m2
4r1k1/p1p2ppp/8/8/1BP3b1/8/P1P1Nq2/2K1RB2 w - -|c1d2 f2e3 d2d1 e8d8 b4d6 d8d6|m3
5Q2/1Q5p/6pk/2p2p2/4pP2/PP2r3/8/5RK1 b - -|h6h5 b7h7 h5g4 h7g6 g4h4 f8h8|m3
1k2rb1r/2Q1pppp/5n2/pN6/8/3P4/1PKN1PPP/2B2B1R b - -|b8a8 c7a7|m1
r4k1r/ppp3p1/8/4R1Np/3P4/4P3/PPPb3P/R4QK1 b - -|f8g8 f1f7|m1
r1b2b1r/1pp2pkp/p7/8/2B1N3/1N3Q2/nPPP2PK/1RB5 b - -|f7f5 f3g3 g7h6 g3g5|m2
3rr1k1/5ppp/p1p5/4p3/3P3P/8/PP3P1P/RK1R4 w - -|d4e5 d8d1 b1c2 d1a1|t
8/1p4pp/6k1/pR6/2P1R1P1/8/PP3PK1/8 b - -|g6f7 b5f5 f7g8 e4e8|m2
7r/1p2kp1p/3Q4/5bb1/1p2P3/8/P1P2PPP/R2R2K1 b - -|e7e8 e4f5 h8g8 d1e1 g5e7 d6e7|m3
r7/5kpp/4p3/3p4/8/2P4K/8/q7 w - -|c3c4 a8a3 h3g4 f7g6 c4c5 a1d4|m3
5k2/1R6/p7/3Pp3/8/2QP2P1/P5P1/4R1K1 b - -|f8e8 c3c8|m1
b1Q5/6pk/8/2P4R/7P/P3p3/2P3P1/4R1K1 b - -|h7g6 c8f5|m1
8/p7/p7/4q3/8/3K4/8/3k4 w - -|d3c4 d1c2 c4b4 e5b5 b4a3 b5a5|m3
6k1/5pp1/2P5/8/2BP4/P4R1P/2P2P2/5K2 b - -|g7g5 f3f7 g8h8 c6c7 h8g8 c7c8q|m3
r1k4r/pbp2QRp/8/8/5b2/2PPp3/PP2P2P/R3KB2 b Q -|a7a6 f7f4 c8b8 f4c7 b8a7 c7b7|m3
k7/1p1Q4/8/p7/P3B2P/2P5/1p3p2/1K1R4 b - -|f2f1r d7b7|m1
4nk1r/ppp2p1p/8/8/1r6/1R5P/1PP1BP1R/4K3 b - -|f7f6 b3b4|t
5k2/6Q1/5P1p/3pppp1/1P6/PP5P/5PPR/5K2 b - -|f8e8 g7e7|m1
7r/p3Q1kp/2p1prp1/8/P1PPb2q/5P2/1P1R4/2KR4 b - -|f6f7 e7h4|t
5kr1/7p/1pq1p3/5p2/8/3b2P1/r4P1P/2K5 w - -|c1d1 c6h1|m1
4R3/1p3pkr/6pp/P2p4/3p4/B7/K1P2r2/8 w - -|a3f8 g7f6|t
2k4r/p1p3p1/8/5P2/2q1p1P1/2P1b3/5R1P/1B4K1 w - -|b1a2 c4a2 f5f6 a2f2 g1h1 h8h2|m3
1b1k1r2/5p1p/6p1/1R2P3/4KP2/8/2P3PP/8 b - -|f8h8 b5b8|t
1Q1R3r/7k/7p/4np2/7P/5pP1/5P2/2q3K1 w - -|g1h2 e5g4 h2h3 c1f1|m2
1k3b1r/2Q3pp/p2p4/1p1N4/4p2q/7P/PP1B1PP1/2R1K1R1 b - -|b8a8 d5b6|m1
1k5r/6p1/3b1p2/7P/1P2P3/P4P2/1r3n2/6K1 w - -|h5h6 f2h3 g1f1 h8c8 h6h7 c8c1|m3
5r2/5k1p/p3p3/Pp2Pp2/1P1P1P1P/1Pr1RK2/6P1/8 b - -|f8b8 e3c3|t
1k2r3/p6p/7P/1p6/4pPp1/2B2q2/5K2/2b5 w - -|f2g1 c1e3 g1h2 f3h3|m2
Q7/pp2k2p/1q3p2/2pb4/8/3B4/PPP2PPK/R1B1R3 b - -|e7f7 a8e8 f7g7 e1e7 d5f7 e7f7|m3
1r4k1/ppqb2p1/4p3/6pp/8/6P1/8/1K6 w - -|g3g4 c7h2 g4h5 b8f8 h5h6 f8f1|m3
2k4r/R1p2ppp/8/8/3rP1bP/5n2/P1PbB1P1/2K4R w - -|c1b1 d4b4 b1a1 d2c3|m2
r4rk1/pPpb3p/3bp1pQ/8/2BP4/2P3P1/P4PP1/R1B1K2R b KQ -|f8b8 h6h7 g8f8 h7h8 f8e7 h1h7|m3
r5k1/ppp1npp1/8/3qp3/3b1P2/1P5P/P1PP3P/2B2RK1 w - -|f1f2 d5f3 f4f5 f3f2 g1h1 f2f3|m3
5r2/ppp5/7k/2R1p3/4P1np/P6B/4KP1P/8 b - -|a7a5 h3g4|t
3rk2r/p1R2pp1/4bn2/4Q2p/3N4/8/PP3PPP/3R2K1 b - -|d8d4 c7c8 e8e7 e5c5 e7d7 c5c7|m3
1k6/1pr5/8/4Q3/P4P2/4B2P/2P2PP1/1R3RK1 b - -|b7b5 e5b5 b8a8 b5b8|m2
r1b1kbr1/ppp1qppp/3p4/2n1p3/4P3/3B1N2/PPPP1PPP/R1BQ1RK1 w q -|c2c3 c5d3|t
r2q1rk1/pppb1ppp/2n1p3/3pN3/3Pn3/7N/PPP1PPPP/RK1Q1B1R b - -|d8b8 e5d7|t
2rq4/p1p3R1/3b4/5k2/P7/1P5P/2Q2PP1/4R1K1 b - -|f5f6 c2g6|m1
1r3k2/4Np2/5P2/R7/p6p/P6P/1P6/4R1K1 b - -|b8e8 a5h5 e8d8 h5h8|m2
6k1/1pN2p2/3pb2Q/4p3/1P6/3P4/r1P1PPPP/3RKB1R b K -|e6f5 c7e8 b7b6 e8f6|m2
r1b2Q2/1p1k1p2/2p1p1p1/3pP2p/5q2/3BBN2/PPP2PPP/R4RK1 b - -|f4g4 f8f7 d7d8 e3b6|m2
r6r/p1p1kbpp/2p5/2b5/3q1P2/8/PP1P1NPP/R1B3K1 w - -|a2a4 d4f2 g1h1 f2e1|m2
6r1/p1p4p/5k1p/1p5P/2n2r2/8/8/3b1K2 w - -|f1e1 g8g1|m1
Q7/1pkn4/r3n3/8/1P6/Pq6/8/K7 w - -|a8a7 a6a7 b4b5 a7a3|m2
r4rk1/1pp3pp/pnn5/3Pp3/8/P2q3P/1P3P2/1K3R1R w - -|b1c1 c6d4 d5d6 d4b3|m2
r3kb1r/ppp2ppp/2n1p3/7q/3PP3/P3P1P1/1PP4P/R1BQ1RK1 b - -|a8d8 d1h5|t
1k1B4/8/B3p3/2pp1P2/1p6/4P2p/PPPR3P/4R1K1 b - -|e6f5 d8b6 b8a8 d2d5 a8b8 d5d8|m3
6k1/1bp5/p7/P2p1p2/2r2P2/4P3/1P4K1/R1Bq4 w - -|a1a2 c4c2 c1d2 c2d2 g2g3 d1g4|m3
7k/1p3Q1p/5p2/1pq5/2P5/8/r2K2nP/3R3R w - -|d2c3 c5a3 c3d4 a3e3 d4d5 e3e5|m3
4kb1r/4ppp1/p1p4p/4Nr2/3P2B1/P2P4/1P1B1PPP/1RR3K1 b k -|f5f6 g4d7 e8d8 d2a5|m2
1k1r4/p4pp1/1pp5/1P4P1/P3P3/1P2q3/8/RK5r w - -|b1a2 e3d2 a2a3 h1a1|m2
5r1k/p1p2ppp/8/5P2/1P5P/8/Pq6/4rK1R w - -|f1e1 f8e8 e1d1 e8e2 f5f6 b2c2|m3
r4rk1/1ppq1ppp/p7/3p1N2/1b1P2n1/1P1pB3/PP2PPPP/R1K2B1R w - -|f2f3 d7c6 c1b1 c6c2|m2
4k2r/pp3ppp/5p2/8/4P3/qN5P/P1r2PBP/R1B2RK1 b k -|c2a2 c1a3|t
8/2k2p1p/2pQb3/8/8/B4N2/P1PP1PPP/3QK2R b K -|c7c8 d1b1 e6b3 b1b3 f7f6 b3b8|m3
4r1rk/7p/5p1p/8/2pq4/3n4/1P6/2K3R1 w - -|c1b1 d4b2|m1
r1b1k2r/pppp1pp1/2nb4/4p2p/3nP3/3KNq2/PPPP1P2/RNB2B1R w kq h6|f1g2 f3e2 d3c3 d6b4|m2
5R2/1p4p1/p1b1k2p/Q3B3/3P4/4P1P1/PPP2K1P/R7 b - -|h6h5 a5c5 b7b6 c5d6|m2
4r1k1/pp5p/3pp3/6p1/3PP3/3N3P/4r3/3K1q2 w - -|d3e1 f1e1|m1
1r2kb1r/1p1bppp1/5n2/1B1pN3/3P4/4P2P/P1P2PP1/R3K2R w KQ -|f2f3 d7b5|t
r1RQ4/p5p1/3k3p/5p2/1P6/8/P4PKP/8 b - -|d6e5 d8e7 e5d5 c8c5 d5d4 e7e3|m3
2r3k1/2p3pp/p5r1/2Q5/4p3/P3P3/1PP5/R1B2K1q w - -|f1e2 g6g2|m1
r3r2k/p1p1P1Rp/1p5B/2n2p2/2Q5/2P5/P1P2P1P/R4K2 b - -|e8c8 c4f7 a8b8 g7h7|m2
4r3/p4Q2/3p2pk/p2p1p2/3PbP2/P6P/1Kq3P1/8 w - -|b2a1 c2b1|m1
8/8/8/2kn2p1/1q6/K7/8/8 w - -|a3a2 d5c3 a2a1 b4a3|m2
5k1r/1pp2p1p/p1b5/5P2/2q5/1N2P2P/2Pr4/5K2 w - -|f1g1 h8g8|m1
1Q4k1/5rp1/2p1Np2/1pP1R2p/p6P/8/PPP2PP1/R5K1 b - -|g8h7 e5h5 h7g6 e6f4|m2
4k1r1/5pbp/3Q2p1/2P5/8/7P/PP3PP1/4RRK1 b - -|g7e5 e1e5|m1
r1br3k/1p1pNp1p/p2B4/4p1Q1/4P3/5P2/PPP1NP1P/R1R3K1 b - -|f7f6 g5f6|m1
1k1b2Q1/3R4/4p3/pp6/6p1/P7/RPP2P1P/7K b - -|e6e5 g8d8|m1
r3r1k1/pp4pp/8/8/1Pp5/P1P1pP1b/4KBq1/R7 w - -|e2d1 e3f2 b4b5 f2f1q|m2
4r3/2p2p2/p6p/5pk1/8/1P3K1P/PP1R4/4q3 w - -|d2g2 g5h4 g2g4 f5g4 f3f4 e1e4|m3
4r1k1/2p1NpP1/8/2p5/2Pp2QP/8/3q1P2/1R4K1 b - -|e8e7 b1b8 e7e8 b8e8 g8h7 e8h8|m3
2kr4/1pp3pp/p7/8/2P1K1q1/5r2/5P1P/8 w - -|e4e5 g4f5|m1
rn1qkb1r/1p2pppp/p7/1NpnB3/Q2p4/2PP1P2/PP3PPP/R3KB1R b KQkq -|d8b6 b5c7 e8d8 a4e8|m2
5br1/2Rrkpp1/2Qp3p/1N1P4/4N3/4B2B/2P1PP1P/5RK1 b - -|e7e8 c6d7|m1
2k5/7R/8/4N2p/3B1K2/6P1/PP5P/8 b - -|c8d8 d4b6 d8c8 e5c6 h5h4 h7c7|m3
4r2r/ppp2kpp/3b4/6P1/P7/2P2qPP/7K/R3Q3 w - -|e1d1 f3g3 h2h1 g3h2|m2
1B4k1/pp3p2/5n1p/P2p2p1/3Pp1b1/q3P3/2P2PPP/3RKR2 w - -|b8e5 a3c3 d1d2 c3a1 d2d1 a1d1|m3
6r1/1pp1k2p/p7/3b3P/8/P1R3K1/2n2P2/3r4 w - -|g3f4 d1d4 f4f5 d5e6 f5e5 g8g5|m3
N2k1b1r/pp2pp1p/6p1/3p1b2/3P1P2/P3P3/1PKBq3/5R2 w - -|e3e4 f5e4 c2c1 e2f1 d2e1 f1e1|m3
rnb1k2N/ppQ3pp/4p3/5p2/1bPP4/8/P1B2PPP/qN3K1R b q -|a1b2 c7c8|t
4r2r/pR2Pk2/4p3/7p/2pP1Q1p/8/q1P2RPP/6K1 b - -|f7g7 f4g5 g7h7 f2f7|m2
r1k5/p1p4r/3p4/3P1PN1/7p/P7/2R2P1P/5K2 b - -|a7a6 g5h7|t
k3r3/p1p2p1p/8/3p2p1/3Pn1P1/4P3/4qPK1/5R2 w - -|f1c1 e2f2 g2h3 f2g3|m2
5rk1/R7/3qP2p/p7/6Pb/7P/5PK1/8 w - -|e6e7 f8f2 g2g1 d6d1|m2
k7/p1p5/5bN1/7P/4N3/1Q3K2/PP3P1P/R7 b - -|f6b2 e4c5 a7a6 b3b7|m2
r5k1/pp3r2/7p/1P1Q1pp1/3Pn1P1/1P2q1PP/P5K1/R6R w - -|h1g1 e3g3 g2f1 g3f2|m2
r2qk1nr/ppp2ppp/2n1p3/3p4/1b1P1Bb1/4P3/PPPNBPPP/RN1QK2R b KQkq -|f7f6 e2g4|t
8/3k4/8/3K4/8/P7/8/4R3 b - -|d7d8 d5c6 d8c8 e1e8|m2
7Q/1q6/p2k4/P7/8/8/2q1K3/8 w - -|e2e1 b7b1|m1
r4rk1/pp3p2/3p4/2p4p/4P1q1/bP1P4/2P2P2/1R1Q1K1R b - -|g4c8 d1h5 c8h3 h1h3 a8b8 h5h7|m3
k4N1r/2p3p1/Q7/p1p3B1/4P2P/8/PPP1B2P/1K5R b - -|a8b8 f8d7|m1
5k1r/pp3p1p/5n1p/3pn3/3b1K2/1P1P2P1/2P1BP1P/2q5 w - -|f4f5 c1g5|m1
Q3kbnr/p1p1pp1p/8/4Pqp1/5N2/4Bp2/PPP2PPP/R3K1NR b KQk -|f5c8 a8c8|m1
3k1r2/p2b1p1p/1p1B4/2pB2p1/8/2b4P/P1P2PPR/3K4 b - -|a7a6 d6f8|t
6r1/6Qp/8/p6k/3PP1B1/P1P5/6PP/R2K4 b - -|h5h4 g2g3|m1
8/p6p/5ppk/4p3/4Qb1q/P4P2/1r3r1P/2K2R2 w - -|e4e3 f4e3 c1d1 b2b1|m2
r3kb1r/ppp1pp1p/7p/4Pb2/4N3/5N2/PPP2PPP/3RK2R w K -|d1a1 f5e4|t
r2qkb1r/p1p2ppp/2N1pnb1/3p4/8/2N1PQ2/PPP2PPP/R1B2RK1 b kq -|e6e5 c6d8|t
7r/4kp2/8/p2p2b1/3Pr3/p5Pb/6R1/5KR1 w - -|g3g4 g5h4 g4g5 e4e1|m2
4r3/7p/8/6p1/2k5/8/3K4/8 w - -|d2d1 c4c3 d1c1 e8e1|m2
2r1k2B/p6p/2p5/1p2Q3/5N2/2N5/PPP2PPP/R5K1 b - -|e8f8 a1e1 c8b8 e5g7|m2
5kr1/R1N2p1p/5p2/1p1P4/4p3/6N1/1P5P/7K b - -|g8g4 g3f5 g4g1 h1g1 f8g8 a7a8|m3
1N2n3/p1p2pk1/6p1/6r1/4P3/6q1/4b1P1/7K w - -|h1g1 g3g2|m1
8/2p5/4k3/p2pN2p/Pp1P1P1Q/4K3/2P4P/8 b - -|e6f5 h4e7 c7c6 e7f7|m2
r1b1r1k1/pppp1ppp/8/8/2n2P2/2P5/PP2q2P/1R1K4 w - -|d1c1 e2d2|m1
3r4/1pN2k1p/8/2pp4/2n1p2P/PK4r1/2P3P1/8 w - -|b3a4 g3a3 a4b5 a3a5|m2
3rk3/1p5p/p4Q2/8/1PP2K2/6P1/7P/2r5 w - -|c4c5 c1f1|t
1r2k3/pppb1p1p/4pb2/2qp4/8/3QP3/P1PN1PPP/2KR1B1R w - -|d3h7 c5a3 c1b1 a3b2|m2
6kr/ppp2ppp/3p4/3p4/3P1P2/P3r3/1K2q3/R1B5 w - -|c1d2 e2d2 b2b1 e3b3|m2
6k1/4bp2/7p/3Q3B/1r1P1P2/6P1/PP5P/R1B3K1 b - -|e7d8 d5f7 g8h8 h5g6 d8c7 f7f8|m3
r1b1k2Q/pp1p2r1/3Bp1p1/1B2RP2/7p/2P5/PP3PPP/R5K1 b - -|g7g8 h8g8|m1
r1bqk2r/ppp1bppp/2n1p3/1N1p4/3P1B2/2P5/PP2PPPP/R2QKB1R b KQkq -|a7a6 b5c7 e8f8 c7a8|t
5rk1/p1p3pp/8/4pb2/qP5P/2P1P3/1Kr5/7R w - -|b2b1 a4a2|m1
1r3k2/1p3pq1/pb1p4/1p2p3/1P1nP3/8/5P2/3R1RK1 w - -|g1h1 f8e7 d1d3 b8h8 d3h3 h8h3|m3
Q7/5k2/8/5N2/6R1/4Pp2/5P1P/1K6 b - -|f7f6 a8e4 f6f7 e4e7|m2
rr6/3P1pk1/1p3b2/5Qp1/3P4/4P3/1P1B1R2/3R2K1 b - -|f6d8 f5f7 g7h8 f2h2|m2
7r/p1pP2kp/1q4p1/4P3/8/4Q3/P1P3PP/R6K w - -|a1f1 b6e3|t
1r2kb1r/ppp2ppp/8/4p2P/2p1PNPR/2P5/P3KP2/2qb4 w k -|e2f1 d1f3|m1
1r1r2k1/ppp2pp1/5q1p/8/2Q1P3/P7/1P2N2P/R4BKR b - -|f6b6 g1g2|t
1r4k1/p1p2ppp/8/2p4P/2Pp3q/1P1P4/P3rb1K/RQ3R2 w - -|h2g2 h4g3 g2h1 g3h3|m2
7r/5K2/p7/3k4/3bpq1p/8/8/8 w - -|f7e7 f4c7|m1
r5k1/pp4pp/8/5b2/1Pp5/P1P2P2/1K4q1/2R1rq2 w - -|c1c2 g2c2|m1
r1bqk1nr/pppnpB1p/3p3b/6N1/4P3/8/PPPP1PPP/RNBQK2R b KQkq -|e8f8 g5e6 f8f7 d1h5 f7e6 h5f5|m3
r3r1k1/p4Q2/8/5R2/8/P1N1p3/1PP1P2P/1R4K1 b - -|g8h8 f5h5|m1
r4k1r/p1p1nppp/2b5/4P3/2B5/8/PPPN3q/2KR1R2 w - -|f1f7 f8e8|t
3k2r1/5pp1/p2B3p/1rPP1p2/P7/7P/3K4/R7 b - a3|d8d7 a4b5|t
2k5/1p1r3R/8/8/4P1Q1/1P4P1/P1P3KP/8 b - -|b7b6 g4d7 c8b8 d7d8|m2
r1bqkb1r/p1p1nppp/2p5/3p4/2B1P3/8/PPP2PPP/RNBQK2R w KQkq -|h1f1 d5c4|t
5r2/R4B1k/3Q2p1/4P2p/3P4/8/1r3PPP/5RK1 b - -|f8f7 a7f7 h7h6 d6e7 g6g5 e7d6|m3
rn2kb1r/ppp1pppp/4bn2/3pN3/N2P1B2/6P1/PqP1PP1P/R2QKB1R b KQkq -|g7g5 a4b2|t
1r3k1r/1p2qppp/p2P1n2/2b1Nb2/2P1NP2/3Q4/PP4PP/R1B1K2R b KQ -|e7e6 e4c5 f5d3 c5e6|t
1k3r2/2p2p2/1pB2rp1/8/1P1P4/4B3/1R4QP/R5K1 b - -|f6c6 g2c6 b8c8 a1a8|m2
2r2rk1/1pp2pp1/2q5/3K4/p7/6PR/7P/8 w - -|d5d4 f8e8 h3h5 c8d8 h5d5 d8d5|m3
4Q3/3k4/7B/7p/3P1r2/P7/1P3PP1/4R1K1 b - -|d7d6 h6f4 d6d5 e8b5 d5d4 f4e5|m3
1k1r1r2/p1p3p1/2p3n1/3p2b1/3P2qp/N3P3/PPPB1P2/4RRK1 w - -|g1h2 f8f3 a3b5 f3h3|m2
1r5r/1ppk1Q1p/p3p3/8/3B4/8/PPP2PPP/R4RK1 b - -|d7c8 f7e6 c8d8 d4f6|m2
r1b2k1r/ppp1nppp/8/1N6/4B3/8/PPP2PPP/R2QR1K1 b - -|f8e8 b5c7 e8f8 d1d8|m2
8/8/K7/3nk3/1q6/8/8/8 w - -|a6a7 b4b6 a7a8 d5c7|m2
5Q2/p4p1k/7p/1p4p1/4Bp2/P1P5/2P2PPK/2R1R3 b - -|f7f5 e4f5|m1
1rbqkb1r/1p1n1ppp/3pN3/1p6/1p2P3/5N2/P1P1QPPP/R4RK1 b k -|g7g5 e6d8|t
6k1/2p2ppp/p7/3p1p2/3P4/1P1r2PP/r2N3K/8 w - -|h2g1 d3d2 b3b4 a2a1|m2
1r3r2/R4pk1/p7/6p1/3nP3/3n4/1P4P1/1K6 w - -|a7c7 b8b2 b1a1 d4b3|m2
4kbR1/2R5/3Bp3/p6p/2BP3P/2P5/3K1P2/8 b - -|e6e5 g8f8|m1
r2k3q/pp4p1/3p4/5Q2/5B2/PRR5/7P/6K1 b - -|b7b5 f4g5 d8e8 c3e3|m2
r1b1kb1r/ppp2ppp/2np2q1/4p1B1/4P3/3P1N2/PPP2PPP/R2QKB1R w KQkq -|f3d2 g6g5|t
2k2b2/ppp1ppp1/R5p1/3bP3/5Pn1/4p1r1/1PP5/1NB2R1K w - -|f1f3 d5f3|m1
8/8/8/k2K4/8/3N4/7P/1R6 b - -|a5a4 d5c5 a4a3 d3c1 a3a4 b1a1|m3
7Q/p7/p7/2p5/2k5/5r2/2K5/8 w - -|h8b2 f3f2 c2b1 f2b2|t
2rq1b1r/1ppkp1p1/7p/pNP4Q/8/2B1p2P/PPP2PP1/3RKB1R b K -|d7c6 b5a7|m1
r1b4r/pp3p1p/n1p1kb2/5N1Q/2BpP3/P7/1PP2PPP/R1B1K2R b KQ -|e6e5 f2f4 e5e4 f5d6|m2
2bqk1r1/1p1n1p1p/3p2p1/3Q1p2/1BrP2n1/P3PN1P/2P2PP1/R4RK1 b - -|g4f6 d5c4|t
rnbq1rk1/pp1p1ppp/3bp3/2P5/4n3/4BN2/PPPQPPPP/RN2KB1R w KQ -|f3g1 e4d2|t
7k/6p1/2p4p/2p1P3/8/3b4/1P1q1PPP/6K1 w - -|g2g3 d2d1 g1g2 d3f1 g2g1 f1h3|m3
2kr3r/ppp3pp/8/2b1p3/8/1P1P3q/PP3K2/1RB5 w - -|c1e3 h3e3 f2g2 d8d3 b3b4 e3h3|m3
4r1kr/ppp1P1p1/2n1R3/3p4/P2P1PPp/2q5/7P/4R1K1 w - -|e6f6 c3e1 g1g2 h4h3 g2f3 c6d4|m3
8/3R2k1/8/4Prpp/3P4/8/3Q1PPP/5RK1 b - -|g7g8 d2a2 g8h8 a2a8 f5f8 a8f8|m3
rn1qkbnr/ppp2ppp/3p4/4p3/4P1b1/3P1N2/PPP2PPP/RNBQKB1R w KQkq -|f3g1 g4d1|t
8/4k3/R7/8/3P1PK1/P1RP4/8/8 b - -|e7f7 c3c7 f7e8 a6a8|m2
3Q4/3RR1pk/7p/p7/1B6/6P1/5P1P/6K1 b - -|h6h5 e7g7 h7h6 d8h8|m2
4k2r/rp1n2p1/1q2p3/3p1p1p/1B6/P4N2/2Q2PPP/5RK1 w k h6|c2c8 b6d8 c8d8 e8d8|t
6k1/4P2R/p2b2Bp/1p3K2/1P6/2P5/P7/8 b - -|d6e7 h7e7 g8f8 f5f6 f8g8 e7e8|m3
7k/p1p3p1/5n1p/8/3P4/1P5q/P4r1P/1K1R3R w - -|a2a3 h3b3 b1a1 b3a2|m2
Q7/5Rbk/4p1p1/2PpP1Pr/3P4/P3B3/P3b3/2R3K1 b - -|e2c4 a8f8 h5g5 e3g5 c4b5 f8g7|m3
r1br2k1/pp4pp/8/4n3/1ppqN3/6N1/PPK3PP/R4B1R w - -|a2a3 b4b3 c2b1 d4d1|m2
r1b1k1nr/pp1p1ppp/2n1pq2/4B3/4P3/3P1N2/P1PNKPPP/3Q1B1R b kq -|d7d6 e5f6|t`;
